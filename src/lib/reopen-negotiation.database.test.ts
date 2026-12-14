import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const client = '00000000-0000-4000-8000-000000000001';
const worker = '00000000-0000-4000-8000-000000000002';
const stranger = '00000000-0000-4000-8000-000000000003';
let db: PGlite;
const as = (id: string) => db.query("SELECT set_config('app.user_id',$1,false)", [id]);
const one = async <T,>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
type Request = { id: string; status: string; amount: string | null; amount_by: string | null; deadline: Date | null };
const scope = 'x'.repeat(100);
const soon = () => new Date(Date.now() + 5 * 86_400_000).toISOString();
let taskNo = 0;
const finishedTask = async () => {
  const id = `00000000-0000-4000-9000-${String(++taskNo).padStart(12, '0')}`;
  await db.query("INSERT INTO public.tasks(id,client_id,title,status,locked_by,category) VALUES($1,$2,'Logo design','approved',$3,'Design')", [id, client, worker]);
  return id;
};
const ask = (task: string, amount: number | null = 80, deadline: string | null = soon()) => one<Request>('SELECT * FROM public.request_task_reopen($1,$2,$3,$4)', [task, scope, amount, deadline]);
const price = (id: string, amount: number) => one<Request>('SELECT * FROM public.propose_reopen_price($1,$2)', [id, amount]);
const accept = (id: string) => one<Request>('SELECT * FROM public.accept_reopen_price($1)', [id]);
const reject = (id: string) => one<Request>('SELECT * FROM public.reject_reopen_price($1)', [id]);

describe('re-opening a finished task: price negotiation', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
      CREATE TABLE public.profiles(user_id uuid PRIMARY KEY, access_revoked boolean NOT NULL DEFAULT false);
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), client_id uuid, title text, description text, category text, status text, locked_by uuid, locked_at timestamptz, lock_expires_at timestamptz,
        min_price numeric, max_price numeric, price numeric, approved_price numeric, platform_fee numeric, protection_fee numeric, deadline timestamptz, tags text[] DEFAULT '{}', urgent boolean, paid_at timestamptz, payment_reference text);
      CREATE TABLE public.pending_task_posts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), client_id uuid, title text, description text, category text, price numeric, platform_fee numeric, deadline timestamptz,
        tags text[], urgent boolean, status text DEFAULT 'awaiting_payment', task_id uuid, paid_at timestamptz, payment_reference text, blueprint jsonb, reopen_request_id uuid);
      CREATE TABLE public.task_agreements(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), client_agreed_at timestamptz, worker_agreed_at timestamptz, status text, decided_at timestamptz);
      CREATE TABLE public.worker_notifications(worker_id uuid, task_id uuid, kind text, title text, body text);
      CREATE TABLE public.task_reopen_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), task_id uuid NOT NULL, client_id uuid NOT NULL, worker_id uuid NOT NULL, scope text NOT NULL,
        status text NOT NULL DEFAULT 'awaiting_worker', amount numeric, amount_by uuid, post_id uuid, new_task_id uuid, declined_by uuid, created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz);
      CREATE TABLE public.task_reopen_offers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_id uuid NOT NULL, client_id uuid NOT NULL, worker_id uuid NOT NULL, proposed_by uuid NOT NULL, amount numeric NOT NULL, note text, created_at timestamptz NOT NULL DEFAULT now());
      CREATE FUNCTION public.milestone_notify(_user uuid, _task uuid, _kind text, _body text) RETURNS void LANGUAGE sql AS $$ INSERT INTO public.worker_notifications(worker_id,task_id,kind,body) VALUES(_user,_task,_kind,_body) $$;
      CREATE FUNCTION public.task_marketplace_fee(_price numeric) RETURNS numeric LANGUAGE sql IMMUTABLE AS $$ SELECT round(_price*0.08,2) $$;
      CREATE FUNCTION public.worker_payout_verified(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
      CREATE FUNCTION public.request_task_reopen(_task_id uuid, _scope text) RETURNS void LANGUAGE sql AS $$ SELECT $$;
      CREATE FUNCTION public.accept_reopen_price(_request_id uuid) RETURNS public.task_reopen_requests LANGUAGE sql AS $$ SELECT NULL::public.task_reopen_requests $$;
      INSERT INTO public.profiles(user_id) VALUES ('${client}'),('${worker}'),('${stranger}');
    `);
    // accept_reopen_price is unchanged since 0083: take its definition from there.
    const base = readFileSync('drizzle/migrations/0083_recordings_reopen_dto_waitlist.sql', 'utf8');
    const start = base.indexOf('CREATE OR REPLACE FUNCTION public.accept_reopen_price');
    await db.exec(base.slice(start, base.indexOf('END $$;', start) + 7));
    await db.exec(readFileSync('drizzle/migrations/0087_reopen_client_price_open_negotiation.sql', 'utf8'));
    const budgetSql=readFileSync('drizzle/migrations/0120_remove_task_budget_upper_limits.sql','utf8');
    await db.exec(budgetSql.slice(budgetSql.indexOf('-- Quotation and re-opening prices'),budgetSql.indexOf('DO $$ DECLARE d text; BEGIN',budgetSql.indexOf('-- Quotation and re-opening prices'))).replace("d:=pg_get_functiondef(sig::regprocedure);","IF to_regprocedure(sig) IS NULL THEN CONTINUE; END IF; d:=pg_get_functiondef(sig::regprocedure);"));
  });

  it('starts with the client\'s price and deadline, which the worker can accept', async () => {
    const task = await finishedTask();
    await as(client);
    await expect(ask(task, null)).rejects.toThrow(/positive USD/);
    await expect(ask(task, 80, null)).rejects.toThrow(/future deadline/);
    const r = await ask(task, 40000);
    expect(r).toMatchObject({ status: 'negotiating', amount_by: client });
    expect(Number(r.amount)).toBe(40000);
    expect(r.deadline).toBeTruthy();
    // The client cannot accept their own price; the worker can.
    await expect(accept(r.id)).rejects.toThrow(/other side/);
    await as(worker);
    expect((await accept(r.id)).status).toBe('agreed');
  });

  it('lets either side send a new price at any time, also twice in a row', async () => {
    const task = await finishedTask();
    await as(client);
    const r = await ask(task, 80);
    expect(Number((await price(r.id, 90)).amount)).toBe(90);
    await as(worker);
    expect((await price(r.id, 150)).amount_by).toBe(worker);
    expect(Number((await price(r.id, 140)).amount)).toBe(140);
    await as(stranger);
    await expect(price(r.id, 10)).rejects.toThrow(/not found/);
    await as(client);
    expect((await accept(r.id)).status).toBe('agreed');
    expect(Number((await one<{ n: number }>('SELECT count(*)::int n FROM public.task_reopen_offers WHERE request_id=$1', [r.id])).n)).toBe(4);
    await expect(price(r.id, 100)).rejects.toThrow(/no longer open/);
  });

  it('lets the client reject the worker\'s price and keeps the request open for a new one', async () => {
    const task = await finishedTask();
    await as(client);
    const r = await ask(task, 80);
    await as(worker);
    await price(r.id, 200);
    await expect(reject(r.id)).rejects.toThrow(/other side/);
    await as(client);
    const cleared = await reject(r.id);
    expect(cleared).toMatchObject({ status: 'negotiating', amount: null, amount_by: null });
    await expect(accept(r.id)).rejects.toThrow(/no offer/);
    await as(worker);
    expect(Number((await price(r.id, 120)).amount)).toBe(120);
    await as(client);
    expect((await accept(r.id)).status).toBe('agreed');
  });

  it('uses the negotiated price and deadline for the payment step', async () => {
    const task = await finishedTask();
    await as(client);
    const r = await ask(task, 80);
    await as(worker);
    await price(r.id, 120);
    await expect(db.query('SELECT public.start_reopen_post($1,NULL)', [r.id])).rejects.toThrow(/not found/);
    await as(client);
    await expect(db.query('SELECT public.start_reopen_post($1,NULL)', [r.id])).rejects.toThrow(/accept a price/);
    await accept(r.id);
    const post = await one<{ id: string; price: string; deadline: Date; reopen_request_id: string }>('SELECT * FROM public.start_reopen_post($1,NULL)', [r.id]);
    expect(Number(post.price)).toBe(120);
    expect(post.reopen_request_id).toBe(r.id);
    expect(new Date(post.deadline).getTime()).toBe(new Date(r.deadline!).getTime());
  });
});
