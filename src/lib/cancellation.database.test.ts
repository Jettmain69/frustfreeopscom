import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';

const client = '00000000-0000-4000-8000-000000000001';
const worker = '00000000-0000-4000-8000-000000000002';
const other = '00000000-0000-4000-8000-000000000003';
let db: PGlite;
const asUser = async (id: string) => { await db.exec('RESET ROLE'); await db.query("SELECT set_config('app.uid',$1,false)", [id]); await db.exec('SET ROLE authenticated'); };
const migration = (name: string) => readFileSync(new URL(`../../drizzle/migrations/${name}`, import.meta.url), 'utf8');

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO authenticated,service_role; GRANT USAGE ON SCHEMA public TO authenticated;
    CREATE TYPE public.task_status AS ENUM ('open','locked','submitted','approved','cancelled','agreement_pending','payment_due','price_finalized','cancelled_fee_charged');
    CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,name text,wallet_balance numeric NOT NULL DEFAULT 0);
    CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,status public.task_status,paid_at timestamptz,payment_reference text,finalized_price numeric,approved_price numeric,price numeric,platform_fee numeric,pricing_type text DEFAULT 'fixed',project_protection boolean DEFAULT false,protection_fee numeric,locked_by uuid,locked_at timestamptz,deadline timestamptz,active_negotiation_id uuid,cancelled_at timestamptz,cancellation_fee numeric,refund_amount numeric,refund_status text,lock_expires_at timestamptz,title text);
    CREATE TABLE public.task_refunds(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid UNIQUE,client_id uuid,payment_id text,amount numeric CHECK (amount>0),status text DEFAULT 'pending');
    CREATE TABLE public.task_negotiations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,worker_id uuid,status text,decided_at timestamptz);
    CREATE TABLE public.task_agreements(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,worker_id uuid,status text,declined_by uuid,decided_at timestamptz);
    CREATE TABLE public.worker_notifications(worker_id uuid,task_id uuid,kind text,title text,body text,read_at timestamptz,created_at timestamptz DEFAULT now(),UNIQUE(worker_id,task_id,kind));
    CREATE TABLE public.earnings_ledger(worker_id uuid,task_id uuid,amount numeric,type text,gross_amount numeric,commission_amount numeric,client_fee_amount numeric,client_total_amount numeric,UNIQUE(task_id,type));
    CREATE TABLE public.project_blueprints(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,worker_id uuid,status text,version int DEFAULT 1);
    CREATE TABLE public.blueprint_milestones(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),blueprint_id uuid,status text,allocation_cents int);
    CREATE TABLE public.scheduled_calls(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,worker_id uuid,status text,created_at timestamptz DEFAULT now());
    CREATE TABLE public.task_reopen_requests(id uuid PRIMARY KEY, post_id uuid, new_task_id uuid);
    CREATE FUNCTION public.task_marketplace_fee(_price numeric) RETURNS numeric LANGUAGE sql IMMUTABLE STRICT AS $$ SELECT CASE WHEN _price < 20 THEN greatest(1::numeric,round(_price*0.10,2)) WHEN _price < 100 THEN round(_price*0.08,2) WHEN _price < 500 THEN round(_price*0.06,2) ELSE round(_price*0.05,2) END $$;
    INSERT INTO public.profiles(user_id,name) VALUES('${client}','Client'),('${worker}','Worker'),('${other}','Other');
  `);
  await db.exec(migration('0082_cancellation_fee_structure.sql'));
  await db.exec(migration('0084_free_cancellation_refunds_platform_fee.sql'));
  await db.exec(migration('0096_retire_project_protection.sql'));
  await db.exec(migration('0133_remove_cancellation_fee.sql'));
  await db.exec(migration('0134_remove_finalised_cancellation_fee.sql'));
}, 30000);
afterAll(async () => { await db?.close(); });

/** A $200 task ($12 platform fee) whose deadline is 9 days after the worker was assigned `daysIn` days ago. */
const newTask = async (status: string, daysIn = 0, extra = '') => {
  await db.exec('RESET ROLE');
  const assigned = status === 'locked' || status === 'submitted';
  const t = (await db.query<{ id: string }>(`INSERT INTO public.tasks(client_id,status,paid_at,payment_reference,approved_price,price,platform_fee,title,locked_by,locked_at,deadline${extra ? ',project_protection' : ''})
    VALUES($1,$2,now(),'whop:pay_example',200,200,12,'Cancel test',$3,now()-make_interval(days=>$4),now()-make_interval(days=>$4)+interval '9 days'${extra ? ',true' : ''}) RETURNING id`, [client, status, assigned ? worker : null, daysIn])).rows[0];
  return t.id;
};
const cancel = async (task: string) => { await asUser(client); const r = (await db.query<{ refund_amount: string; cancellation_fee: string; cancellation_worker_amount: string | null; status: string }>('SELECT * FROM public.client_cancel_task($1)', [task])).rows[0]; await db.exec('RESET ROLE'); return r; };

it('cancels free before a worker is assigned, even after a worker said they are interested, and returns price plus platform fee', async () => {
  const task = await newTask('open');
  await db.query(`INSERT INTO public.task_negotiations(task_id,worker_id,status) VALUES($1,$2,'active')`, [task, worker]);
  const r = await cancel(task);
  expect(Number(r.cancellation_fee)).toBe(0); expect(Number(r.refund_amount)).toBe(212); expect(r.status).toBe('cancelled');
  expect((await db.query<{ status: string }>('SELECT status FROM public.task_negotiations WHERE task_id=$1', [task])).rows[0].status).toBe('declined');
  expect((await db.query('SELECT 1 FROM public.worker_notifications WHERE task_id=$1 AND worker_id=$2 AND kind=$3', [task, worker, 'task_cancelled'])).rows.length).toBe(1);
});
it('is still free while the project agreement is waiting', async () => {
  const task = await newTask('agreement_pending');
  await db.query(`INSERT INTO public.task_agreements(task_id,worker_id,status) VALUES($1,$2,'pending')`, [task, worker]);
  const r = await cancel(task);
  expect(Number(r.cancellation_fee)).toBe(0); expect(Number(r.refund_amount)).toBe(212);
});
it('charges no cancellation fee after assignment, however early or late the client cancels: the full task price comes back', async () => {
  for (const daysIn of [1, 4, 7]) {
    const r = await cancel(await newTask('locked', daysIn));
    expect(Number(r.cancellation_fee)).toBe(0); expect(Number(r.refund_amount)).toBe(200);
  }
});
it('Project Protection is removed: an older protected flag is cleared and the cancellation is free like any other', async () => {
  const id = await newTask('locked', 7, 'protected');
  expect((await db.query<{ project_protection: boolean }>('SELECT project_protection FROM public.tasks WHERE id=$1', [id])).rows[0].project_protection).toBe(false);
  const r = await cancel(id);
  expect(Number(r.cancellation_fee)).toBe(0); expect(Number(r.refund_amount)).toBe(200);
});
it('pays the worker for completed milestones, less the worker commission, and refunds the rest', async () => {
  const task = await newTask('locked', 7);
  const bp = (await db.query<{ id: string }>(`INSERT INTO public.project_blueprints(task_id,worker_id,status) VALUES($1,$2,'agreed') RETURNING id`, [task, worker])).rows[0].id;
  await db.query(`INSERT INTO public.blueprint_milestones(blueprint_id,status,allocation_cents) VALUES($1,'verified',8000),($1,'pending',12000)`, [bp]);
  const r = await cancel(task);
  // $80 of milestones done: worker gets $80 less 8% ($6.40); client gets $200 - $80 with no cancellation fee.
  expect(Number(r.cancellation_worker_amount)).toBe(80); expect(Number(r.cancellation_fee)).toBe(0); expect(Number(r.refund_amount)).toBe(120);
  expect(Number((await db.query<{ wallet_balance: string }>('SELECT wallet_balance FROM public.profiles WHERE user_id=$1', [worker])).rows[0].wallet_balance)).toBe(73.6);
  const led = (await db.query<{ amount: string; commission_amount: string }>('SELECT amount,commission_amount FROM public.earnings_ledger WHERE task_id=$1', [task])).rows[0];
  expect(Number(led.amount)).toBe(73.6); expect(Number(led.commission_amount)).toBe(6.4);
  // Asking again changes nothing.
  await cancel(task);
  expect(Number((await db.query<{ wallet_balance: string }>('SELECT wallet_balance FROM public.profiles WHERE user_id=$1', [worker])).rows[0].wallet_balance)).toBe(73.6);
});
it('refuses while a submitted milestone waits for review, after delivery, and for anyone but the client', async () => {
  const waiting = await newTask('locked', 1);
  const bp = (await db.query<{ id: string }>(`INSERT INTO public.project_blueprints(task_id,worker_id,status) VALUES($1,$2,'agreed') RETURNING id`, [waiting, worker])).rows[0].id;
  await db.query(`INSERT INTO public.blueprint_milestones(blueprint_id,status,allocation_cents) VALUES($1,'submitted',20000)`, [bp]);
  await expect(cancel(waiting)).rejects.toThrow('Review the milestone');
  await expect(cancel(await newTask('submitted', 1))).rejects.toThrow('delivered the work');
  const task = await newTask('open');
  await asUser(other);
  await expect(db.query('SELECT public.client_cancel_task($1)', [task])).rejects.toThrow('Task not found');
  await expect(db.query('SELECT public.task_cancellation_quote($1)', [task])).rejects.toThrow('Task not found');
  await expect(db.query('SELECT public.cancellation_terms_internal($1)', [task])).rejects.toThrow('permission denied');
  await db.exec('RESET ROLE');
});
it('cancels a finalised, unpaid scheduled task with no fee and tells the worker from the call', async () => {
  await db.exec('RESET ROLE');
  const task = (await db.query<{ id: string }>(`INSERT INTO public.tasks(client_id,status,finalized_price,price,title) VALUES($1,'price_finalized',600,600,'Finalised') RETURNING id`, [client])).rows[0].id;
  await db.query(`INSERT INTO public.scheduled_calls(task_id,worker_id,status) VALUES($1,$2,'completed')`, [task, worker]);
  await asUser(other);
  await expect(db.query('SELECT public.client_cancel_finalized_task($1)', [task])).rejects.toThrow('Task not found');
  await asUser(client);
  const r = (await db.query<{ status: string; cancellation_fee: string; refund_amount: string }>('SELECT * FROM public.client_cancel_finalized_task($1)', [task])).rows[0];
  await db.exec('RESET ROLE');
  expect(r.status).toBe('cancelled'); expect(Number(r.cancellation_fee)).toBe(0); expect(Number(r.refund_amount)).toBe(0);
  expect((await db.query('SELECT 1 FROM public.worker_notifications WHERE task_id=$1 AND worker_id=$2', [task, worker])).rows.length).toBe(1);
});
