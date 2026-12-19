import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';

// Approval credits the worker; a dispute freezes the task. Both lock the task row, so only one of them can win.
const client = '00000000-0000-4000-8000-0000000000c1', worker = '00000000-0000-4000-8000-0000000000d1';
const read = (name: string) => readFileSync(new URL(`../../drizzle/migrations/${name}`, import.meta.url), 'utf8');
const fn = (sql: string, start: string, end: string) => { const i = sql.indexOf(start); return sql.slice(i, sql.indexOf(end, i) + end.length); };
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    CREATE TYPE public.task_status AS ENUM ('open','locked','submitted','approved','disputed');
    CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,wallet_balance numeric NOT NULL DEFAULT 0);
    CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,locked_by uuid,status public.task_status,price numeric,auto_approved_at timestamptz,delivered_final_at timestamptz,dispute_deadline timestamptz,
      revision_note text,rejected_at timestamptz,lock_expires_at timestamptz,flagged_for_admin boolean DEFAULT false,dispute_reason text,support_alerted_at timestamptz,worker_revision_proposal text,worker_revision_proposed_at timestamptz);
    CREATE TABLE public.dispute_resolutions(task_id uuid);
    CREATE TABLE public.user_roles(user_id uuid,role text);
    CREATE TABLE public.earnings_ledger(id uuid DEFAULT gen_random_uuid(),worker_id uuid,task_id uuid,amount numeric,type text DEFAULT 'credit',gross_amount numeric,commission_amount numeric,client_fee_amount numeric,client_total_amount numeric,UNIQUE(task_id,type));
    CREATE FUNCTION public.dispute_window() RETURNS interval LANGUAGE sql AS $$ SELECT interval '48 hours' $$;
    INSERT INTO public.profiles(user_id) VALUES('${client}'),('${worker}'); INSERT INTO public.user_roles VALUES('${worker}','worker');`);
  const fees = read('0012_tiered_marketplace_fees.sql');
  await db.exec(fn(fees, 'CREATE FUNCTION public.task_marketplace_fee', '$$;'));
  await db.exec(fn(fees, 'CREATE OR REPLACE FUNCTION public.credit_approved_task_wallet', 'END; $$;'));
  await db.exec(read('0011_atomic_approval_wallet_credits.sql').split('\n').find(l => l.startsWith('CREATE TRIGGER credit_approved_task_wallet'))!);
  await db.exec(fn(read('0092_owner_list_6_dec.sql'), 'CREATE OR REPLACE FUNCTION public.review_submission', 'END; $function$;'));
  await db.exec(fn(read('0074_worker_parity_disputes_client_profile_message_alerts.sql'), 'CREATE FUNCTION public.worker_raise_dispute', 'END $$;'));
}, 30000);
afterAll(async () => { await db?.close(); });

const submitted = async () => { await db.query('UPDATE public.profiles SET wallet_balance=0 WHERE user_id=$1', [worker]); return (await db.query<{ id: string }>(`INSERT INTO public.tasks(client_id,locked_by,status,price) VALUES($1,$2,'submitted',100) RETURNING id`, [client, worker])).rows[0].id; };
// Each call signs in and acts in one round trip, so two calls fired together cannot swap identities.
const approve = (id: string) => db.exec(`SELECT set_config('app.uid','${client}',false); SELECT public.review_submission('${id}','approve');`);
const dispute = (id: string) => db.exec(`SELECT set_config('app.uid','${worker}',false); SELECT public.worker_raise_dispute('${id}','The brief changed after I delivered');`);
const state = async (id: string) => ({
  status: (await db.query<{ status: string }>('SELECT status FROM public.tasks WHERE id=$1', [id])).rows[0].status,
  wallet: Number((await db.query<{ wallet_balance: string }>('SELECT wallet_balance FROM public.profiles WHERE user_id=$1', [worker])).rows[0].wallet_balance),
  credits: (await db.query('SELECT 1 FROM public.earnings_ledger WHERE task_id=$1', [id])).rows.length,
});

it('an approval that lands first pays the worker once, and the dispute is then refused', async () => {
  const id = await submitted();
  await approve(id);
  await expect(dispute(id)).rejects.toThrow('only be raised while the task is in progress or awaiting review');
  expect(await state(id)).toEqual({ status: 'approved', wallet: 94, credits: 1 });
});
it('a dispute that lands first freezes the task, and the approval is then refused with nothing credited', async () => {
  const id = await submitted();
  await dispute(id);
  await expect(approve(id)).rejects.toThrow('not awaiting your review');
  expect(await state(id)).toEqual({ status: 'disputed', wallet: 0, credits: 0 });
});
it.each([['approval', 'approved', 94, 1], ['dispute', 'disputed', 0, 0]] as const)('fired together with the %s first, exactly one wins and the wallet matches the winner', async (first, status, wallet, credits) => {
  const id = await submitted();
  const results = await Promise.allSettled(first === 'approval' ? [approve(id), dispute(id)] : [dispute(id), approve(id)]);
  expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
  expect(await state(id)).toEqual({ status, wallet, credits });
  // On the live database both functions take the same row lock, which is what serialises them.
  for (const name of ['review_submission(uuid,text,text)', 'worker_raise_dispute(uuid,text)']) expect((await db.query<{ d: string }>(`SELECT pg_get_functiondef('public.${name}'::regprocedure) AS d`)).rows[0].d).toContain('FOR UPDATE');
});
