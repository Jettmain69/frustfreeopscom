import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const client = '00000000-0000-4000-8000-000000000001';
const worker = '00000000-0000-4000-8000-000000000002';
const other = '00000000-0000-4000-8000-000000000003';
let db: PGlite;
const as = (id: string) => db.query("SELECT set_config('app.user_id',$1,false)", [id]);
const one = async <T,>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
type Task = { id: string; status: string; price: string; approved_price: string; platform_fee: string; paid_at: Date | null; locked_by: string | null; active_negotiation_id: string | null };
const post = async (price = 50) => { await as(client); return one<Task>("SELECT * FROM public.submit_task_for_pricing('Logo','Design a logo','Design',$1,$1,now()+interval '7 days')", [price]); };
const interest = async (taskId: string, who = worker) => { await as(who); return one<{ id: string; status: string }>('SELECT * FROM public.start_task_negotiation($1)', [taskId]); };
const decide = async (id: string, accept: boolean) => { await as(client); return one<Task>('SELECT * FROM public.decide_task_negotiation($1,$2)', [id, accept]); };
const pay = (taskId: string, amount: number) => one<Task>("SELECT * FROM public.confirm_task_payment_internal($1,$2,'whop:pay_abc123',NULL)", [taskId, amount]);
const fn = (sql: string, name: string) => {
  const start = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  if (start < 0) throw new Error(`${name} not found`);
  return sql.slice(start, sql.indexOf('$function$;', start) + '$function$;'.length);
};

describe('tasks go live without approval and every client reviews interested workers', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
      CREATE TYPE public.app_role AS ENUM ('client','worker');
      CREATE TYPE public.task_status AS ENUM ('open','locked','submitted','approved','pending_price_review','needs_client_revision','payment_due','price_finalized','agreement_pending','cancelled');
      CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,name text,business_name text,typical_needs text,plan text DEFAULT 'free',avatar_url text);
      CREATE TABLE public.user_roles(user_id uuid,role public.app_role);
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,description text,category text,min_price numeric,max_price numeric,price numeric,approved_price numeric,finalized_price numeric,platform_fee numeric,protection_fee numeric,project_protection boolean DEFAULT false,status public.task_status,deadline timestamptz,locked_by uuid,locked_at timestamptz,lock_expires_at timestamptz,active_negotiation_id uuid,paid_at timestamptz,payment_reference text,payment_confirmed_by uuid,cancelled_at timestamptz,cancellation_fee numeric,refund_amount numeric,refund_status text,pricing_review_comment text,pricing_reviewed_by uuid,pricing_reviewed_at timestamptz);
      CREATE TABLE public.task_negotiations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,worker_id uuid,client_id uuid,status text DEFAULT 'active',started_at timestamptz DEFAULT now(),decided_at timestamptz,accept_on_payment boolean NOT NULL DEFAULT false);
      CREATE TABLE public.worker_notifications(worker_id uuid,task_id uuid,kind text,title text,body text,read_at timestamptz,created_at timestamptz DEFAULT now(),UNIQUE(worker_id,task_id,kind));
      CREATE TABLE public.scheduled_calls(task_id uuid,worker_id uuid,status text,created_at timestamptz DEFAULT now());
      CREATE TABLE public.task_refunds(task_id uuid,client_id uuid,payment_id text,amount numeric);
      CREATE FUNCTION public.release_expired_locks() RETURNS integer LANGUAGE sql AS $$ SELECT 0 $$;
      CREATE FUNCTION public.worker_payout_verified(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
      CREATE FUNCTION public.task_marketplace_fee(_price numeric) RETURNS numeric LANGUAGE sql AS $$ SELECT round(_price*0.08,2) $$;
      CREATE FUNCTION public.create_task_agreement_internal(uuid,uuid,text) RETURNS void LANGUAGE sql AS $$ SELECT NULL::void $$;
      CREATE FUNCTION public.lock_task_to_worker_internal(_task_id uuid,_worker_id uuid) RETURNS public.tasks LANGUAGE plpgsql AS $$ DECLARE t public.tasks; BEGIN
        SELECT * INTO t FROM public.tasks WHERE id=_task_id;
        IF t.paid_at IS NULL OR t.payment_reference IS NULL THEN RAISE EXCEPTION 'Payment must be confirmed before work starts'; END IF;
        UPDATE public.tasks SET status='locked',locked_by=_worker_id,locked_at=now(),active_negotiation_id=NULL,lock_expires_at=now()+interval '24 hours' WHERE id=_task_id RETURNING * INTO t; RETURN t; END $$;
      INSERT INTO public.profiles(user_id,name,business_name,typical_needs,plan) VALUES ('${client}','Client','Acme Studio','Design help','free'),('${worker}','Worker',NULL,NULL,'free'),('${other}','Other',NULL,NULL,'free');
      INSERT INTO public.user_roles VALUES ('${client}','client'),('${worker}','worker'),('${other}','worker');
    `);
    const sql = readFileSync(new URL('../../drizzle/migrations/0066_direct_publish_worker_review_avatars.sql', import.meta.url), 'utf8');
    for (const name of ['submit_task_for_pricing', 'start_task_negotiation', 'decide_task_negotiation', 'confirm_task_payment_internal', 'client_cancel_task']) await db.exec(fn(sql, name));
  }, 30000);
  afterAll(async () => { await db?.close(); });

  it('puts a posted task live immediately at the client price, with no review step', async () => {
    const t = await post(50);
    expect(t.status).toBe('open');
    expect(Number(t.approved_price)).toBe(50); expect(Number(t.price)).toBe(50); expect(Number(t.platform_fee)).toBe(4);
    expect(t.paid_at).toBeNull();
  });
  it('never assigns a Free client\'s task automatically when a worker is interested', async () => {
    const t = await post(); const n = await interest(t.id);
    expect(n.status).toBe('active');
    const after = await one<Task>('SELECT * FROM public.tasks WHERE id=$1', [t.id]);
    expect(after.status).toBe('open'); expect(after.locked_by).toBeNull(); expect(after.active_negotiation_id).toBe(n.id);
  });
  it('declining reopens the task for other workers and keeps the declined worker out', async () => {
    const t = await post(); const n = await interest(t.id);
    const after = await decide(n.id, false);
    expect(after.status).toBe('open'); expect(after.active_negotiation_id).toBeNull();
    await expect(interest(t.id)).rejects.toThrow('declined your interest');
    expect((await interest(t.id, other)).status).toBe('active');
  });
  it('accepting on an unpaid task starts no work until the payment is confirmed, then assigns that worker', async () => {
    const t = await post(50); const n = await interest(t.id);
    const accepted = await decide(n.id, true);
    expect(accepted.status).toBe('open'); expect(accepted.locked_by).toBeNull();
    await expect(pay(t.id, 53.99)).rejects.toThrow('less than the amount owed');
    const paid = await pay(t.id, 54);
    expect(paid.status).toBe('locked'); expect(paid.locked_by).toBe(worker); expect(paid.paid_at).not.toBeNull();
    expect((await one<{ status: string }>('SELECT status FROM public.task_negotiations WHERE id=$1', [n.id])).status).toBe('accepted');
  });
  it('paying without accepting leaves the worker waiting for the client\'s decision; accepting then assigns at once', async () => {
    const t = await post(50); const n = await interest(t.id);
    const paid = await pay(t.id, 54);
    expect(paid.status).toBe('open'); expect(paid.locked_by).toBeNull();
    const accepted = await decide(n.id, true);
    expect(accepted.status).toBe('locked'); expect(accepted.locked_by).toBe(worker);
  });
  it('lets only the task client decide', async () => {
    const t = await post(); const n = await interest(t.id);
    await as(other);
    await expect(db.query('SELECT public.decide_task_negotiation($1,true)', [n.id])).rejects.toThrow('Only the task client');
  });
  it('withdraws an unpaid live task at no charge and releases the waiting worker', async () => {
    const t = await post(); const n = await interest(t.id);
    await as(client);
    const cancelled = await one<Task & { refund_amount: string }>('SELECT * FROM public.client_cancel_task($1)', [t.id]);
    expect(cancelled.status).toBe('cancelled'); expect(Number(cancelled.refund_amount)).toBe(0);
    expect((await db.query('SELECT 1 FROM public.task_refunds')).rows).toHaveLength(0);
    expect((await one<{ status: string }>('SELECT status FROM public.task_negotiations WHERE id=$1', [n.id])).status).toBe('declined');
  });
});
