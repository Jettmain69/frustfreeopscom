import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
const client = '00000000-0000-4000-8000-000000000001';
const approved = '00000000-0000-4000-8000-000000000002';
const pending = '00000000-0000-4000-8000-000000000003';
const blank = '00000000-0000-4000-8000-000000000004';
const source = (file: string) => readFileSync(new URL(`../../drizzle/migrations/${file}.sql`, import.meta.url), 'utf8');
const routine = (sql: string, name: string) => {
  const start = sql.indexOf(`CREATE FUNCTION public.${name}(`) >= 0 ? sql.indexOf(`CREATE FUNCTION public.${name}(`) : sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  if (start < 0) throw new Error(`Missing ${name}`);
  return sql.slice(start, sql.indexOf('$$;', start) + 3);
};
let db: PGlite;
const asUser = async (id: string) => { await db.exec('RESET ROLE'); await db.query("SELECT set_config('app.uid',$1,false)", [id]); await db.exec('SET ROLE authenticated'); };
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO authenticated;
    CREATE TYPE public.app_role AS ENUM ('client','worker');
    CREATE TYPE public.verification_status AS ENUM ('unverified','pending','verified');
    CREATE TYPE public.task_status AS ENUM ('open','locked','pending_price_review','payment_due','needs_client_revision');
    CREATE TABLE public.profiles(user_id uuid PRIMARY KEY, plan text DEFAULT 'free', business_name text,typical_needs text,whop_account_id text,whop_verification_status text DEFAULT 'not_started',identity_verification_status text DEFAULT 'unverified',verification_status public.verification_status DEFAULT 'unverified',wallet_balance numeric DEFAULT 20,payout_preference text DEFAULT 'weekly');
    CREATE TABLE public.user_roles(user_id uuid,role public.app_role);
    CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,description text,category text,min_price numeric,max_price numeric,approved_price numeric,price numeric,status public.task_status,locked_by uuid,deadline timestamptz,created_at timestamptz DEFAULT now(),pricing_review_comment text,pricing_reviewed_by uuid,pricing_reviewed_at timestamptz);
    ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON public.profiles,public.user_roles,public.tasks TO authenticated;
    CREATE POLICY "Clients and workers can view eligible tasks" ON public.tasks FOR SELECT TO authenticated USING(true);
    CREATE TABLE public.identity_verification_submissions(id uuid);
    CREATE TABLE public.payout_requests(id uuid DEFAULT gen_random_uuid(),worker_id uuid,amount numeric,payout_preference text);
    CREATE FUNCTION public.require_client_kyc() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
    CREATE TRIGGER client_gate BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.require_client_kyc();
    INSERT INTO public.profiles(user_id,whop_account_id,whop_verification_status,identity_verification_status) VALUES ('${client}',NULL,'not_started','unverified'),('${approved}','acct_test','approved','unverified'),('${pending}','acct_pending','pending','verified'),('${blank}',NULL,'not_started','unverified');
    INSERT INTO public.user_roles VALUES('${client}','client'),('${approved}','worker'),('${pending}','worker'),('${blank}','client');
  `);
  const plans = source('0032_free_pro_plans_and_monthly_task_limits');
  await db.exec(plans.slice(plans.indexOf('CREATE FUNCTION public.plan_config'), plans.indexOf('ALTER POLICY')));
  await db.exec(routine(source('0033_pro_direct_selection_notifications'), 'initialize_worker_task_access'));
  await db.exec(routine(plans, 'worker_task_feed'));
  await db.exec(source('0042_whop_worker_onboarding_client_profile_gate'));
  await db.exec(source('0043_live_whop_payout_verification'));
  await db.exec(source('0044_enforce_live_whop_withdrawals'));
  await db.query("UPDATE public.profiles SET whop_account_environment='live',whop_verification_status='approved' WHERE user_id=$1",[approved]);
  await asUser(client);
  await db.query("SELECT public.save_client_profile('Example Studio','Research and data entry')");
  await db.exec('RESET ROLE');
  await db.query("INSERT INTO public.tasks(client_id,title,status,price,approved_price) VALUES($1,'Paid task','open',10,10),($1,'Unpaid task','payment_due',10,10)",[client]);
}, 30000);
afterAll(async () => { await db?.close(); });
it('lets an unverified client save their profile and retains the values', async () => {
  await asUser(client);
  const result = (await db.query<{business_name:string;identity_verification_status:string}>("SELECT business_name,identity_verification_status FROM public.profiles WHERE user_id=$1",[client])).rows[0];
  expect(result).toEqual({business_name:'Example Studio',identity_verification_status:'unverified'});
});
it('blocks posting until business name and typical needs are supplied', async () => {
  await db.exec('RESET ROLE');
  await expect(db.query("INSERT INTO public.tasks(client_id,status) VALUES($1,'pending_price_review')",[blank])).rejects.toThrow('Complete profile setup');
  await db.query("INSERT INTO public.tasks(client_id,status) VALUES($1,'pending_price_review')",[client]);
});
it('synchronizes verified identity only for live Whop-approved workers', async () => {
  await asUser(approved);
  expect((await db.query<{v:boolean}>('SELECT public.worker_payout_verified($1) v',[approved])).rows[0].v).toBe(true);
  expect((await db.query<{v:boolean}>('SELECT public.worker_payout_verified($1) v',[pending])).rows[0].v).toBe(false);
});
// Historic rule of migration 0042. Since 0128 workers browse before payout setup: see worker-browse.database.test.ts.
it('blocks pending workers from both feeds and direct open-task reads', async () => {
  await asUser(pending);
  await expect(db.query('SELECT public.worker_task_feed()')).rejects.toThrow('Complete automated payout verification');
  expect((await db.query("SELECT id FROM public.tasks WHERE status='open'")).rows).toHaveLength(0);
});
it('approved workers see only paid open tasks, then lose access on revocation', async () => {
  await asUser(approved);
  const feed = (await db.query<{f:{tasks:{title:string}[]}}>('SELECT public.worker_task_feed() f')).rows[0].f;
  expect(feed.tasks.map(t=>t.title)).toEqual(['Paid task']);
  await db.exec('RESET ROLE');
  await db.query("UPDATE public.profiles SET whop_verification_status='rejected' WHERE user_id=$1",[approved]);
  await asUser(approved);
  await expect(db.query('SELECT public.worker_task_feed()')).rejects.toThrow('Complete automated payout verification');
});
it('cannot self-verify or use retired manual review', async () => {
  await asUser(pending);
  await expect(db.query("UPDATE public.profiles SET whop_verification_status='approved' WHERE user_id=$1",[pending])).rejects.toThrow('permission denied');
  await expect(db.query("SELECT public.submit_identity_verification('test','')")).rejects.toThrow('Manual identity verification is retired');
  await expect(db.query("SELECT public.admin_review_identity_verification($1,true,'')",[pending])).rejects.toThrow('Manual identity review is retired');
});
it('workers cannot save a client business profile', async () => {
  await asUser(pending);
  await expect(db.query("SELECT public.save_client_profile('Example Studio','Research')")).rejects.toThrow('Clients only');
});

it('preserves sandbox account references without accepting sandbox verification', async () => {
  await db.exec('RESET ROLE');
  await db.query("UPDATE public.profiles SET whop_verification_status='approved' WHERE user_id=$1",[pending]);
  await asUser(pending);
  expect((await db.query<{v:boolean}>('SELECT public.worker_payout_verified($1) v',[pending])).rows[0].v).toBe(false);
  expect((await db.query<{id:string}>('SELECT whop_sandbox_account_id id FROM public.profiles WHERE user_id=$1',[pending])).rows[0].id).toBe('acct_pending');
});

it('blocks sandbox-approved withdrawals without reserving balance', async () => {
  await asUser(pending);
  await expect(db.query('SELECT public.request_withdrawal(10)')).rejects.toThrow('Complete live payout verification');
  expect((await db.query<{balance:number}>('SELECT wallet_balance::integer balance FROM public.profiles WHERE user_id=$1',[pending])).rows[0].balance).toBe(20);
});
