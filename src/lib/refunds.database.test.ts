import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
const owner = '1372afe9-f8a2-4e32-9dec-e8fb38910a16';
const support = '302390a0-ed56-43bd-88b4-a32f71b89ef3';
const client = '00000000-0000-4000-8000-000000000001';
let db: PGlite;
const asUser = async (id: string, role = 'authenticated') => { await db.exec('RESET ROLE'); await db.query("SELECT set_config('app.uid',$1,false)", [id]); await db.exec(`SET ROLE ${role}`); };
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO authenticated,service_role;
    CREATE TYPE public.task_status AS ENUM ('open','locked','cancelled','agreement_pending','payment_due');
    CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,name text);
    CREATE TABLE public.user_roles(user_id uuid,role text);
    CREATE TABLE public.user_team_roles(user_id uuid,team_role text);
    CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,status public.task_status,paid_at timestamptz,payment_reference text,finalized_price numeric,approved_price numeric,price numeric,project_protection boolean,locked_by uuid,active_negotiation_id uuid,cancelled_at timestamptz,cancellation_fee numeric,refund_amount numeric,lock_expires_at timestamptz,title text);
    CREATE TABLE public.worker_notifications(worker_id uuid,task_id uuid,kind text,title text,body text,UNIQUE(worker_id,task_id,kind));
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT auth.uid() IN ('${owner}'::uuid,'${support}'::uuid) $$;
    CREATE FUNCTION public.respond_task_agreement() RETURNS void LANGUAGE plpgsql AS $$ DECLARE a record; t public.tasks; BEGIN IF a.client_agreed_at IS NOT NULL AND a.worker_agreed_at IS NOT NULL THEN NULL; END IF; END $$;
    CREATE FUNCTION public.confirm_task_payment_internal(_task_id uuid,_amount numeric,_reference text,_actor uuid) RETURNS public.tasks LANGUAGE plpgsql AS $$ DECLARE t public.tasks; BEGIN SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE; RETURN t; END $$;
    INSERT INTO public.profiles VALUES('${owner}','Owner'),('${support}','Support'),('${client}','Client');
    INSERT INTO public.user_roles VALUES('${owner}','client'); INSERT INTO public.user_team_roles VALUES('${owner}','super_admin'),('${support}','support');
  `);
  await db.exec(readFileSync(new URL('../../drizzle/migrations/0053_automated_refunds_and_owner_role_protection.sql', import.meta.url),'utf8'));
  await db.exec(readFileSync(new URL('../../drizzle/migrations/0054_protect_owner_account_and_require_funded_confirmations.sql', import.meta.url),'utf8'));
  await db.exec('ALTER TABLE public.profiles ADD COLUMN rating_avg numeric');
  await db.exec(readFileSync(new URL('../../drizzle/migrations/0100_owner_can_be_rated.sql', import.meta.url),'utf8'));
}, 30000);
afterAll(async () => { await db?.close(); });
const newTask = async (protectedTask: boolean, status = 'open', reference = 'whop:pay_example') => {
  await db.exec('RESET ROLE');
  const t = (await db.query<{id:string}>(`INSERT INTO public.tasks(client_id,status,paid_at,payment_reference,approved_price,price,project_protection,title) VALUES($1,$2,now(),$3,500,500,$4,'Refund test') RETURNING id`,[client,status,reference,protectedTask])).rows[0];
  await asUser(client); return t.id;
};
it('protected cancellation refunds the full $500 work price with zero cancellation fee', async () => {
  const task = await newTask(true,'locked');
  const r = (await db.query<{amount:string;status:string}>('SELECT * FROM public.request_task_refund($1)',[task])).rows[0];
  expect(Number(r.amount)).toBe(500); expect(r.status).toBe('pending');
  await db.exec('RESET ROLE');
  expect((await db.query<{cancellation_fee:string}>('SELECT cancellation_fee FROM public.tasks WHERE id=$1',[task])).rows[0].cancellation_fee).toBe('0');
});
it('unprotected open cancellation refunds $475 after a $25 fee; duplicate requests share one ID', async () => {
  const task = await newTask(false);
  const r = (await db.query<{id:string;amount:string}>('SELECT * FROM public.request_task_refund($1)',[task])).rows[0];
  expect(Number(r.amount)).toBe(475);
  expect((await db.query<{id:string}>('SELECT * FROM public.request_task_refund($1)',[task])).rows[0].id).toBe(r.id);
});
it('blocks unprotected locked cancellation and manually marked payments without a Whop reference', async () => {
  const locked = await newTask(false,'locked'); await expect(db.query('SELECT public.request_task_refund($1)',[locked])).rejects.toThrow('not eligible');
  const manual = await newTask(true,'open','manual:example'); await expect(db.query('SELECT public.request_task_refund($1)',[manual])).rejects.toThrow('Whop payment reference');
});
it('blocks another client from requesting or seeing a refund', async () => {
  const task = await newTask(true); await db.query('SELECT public.request_task_refund($1)',[task]);
  await asUser('00000000-0000-4000-8000-000000000009');
  await expect(db.query('SELECT public.request_task_refund($1)',[task])).rejects.toThrow('Task not found');
  expect((await db.query('SELECT * FROM public.task_refunds')).rows).toHaveLength(0);
});
it('only payment service can confirm, and only the matching payment/amount completes a refund', async () => {
  const task = await newTask(true);
  const r = (await db.query<{id:string}>('SELECT * FROM public.request_task_refund($1)',[task])).rows[0];
  await expect(db.query("SELECT public.start_task_refund_internal($1,0)",[r.id])).rejects.toThrow('permission denied');
  await asUser('', 'service_role'); await db.query('SELECT public.start_task_refund_internal($1,0)',[r.id]);
  await expect(db.query("SELECT public.finish_task_refund_internal($1,'pay_other',500,'usd',NULL)",[r.id])).rejects.toThrow('mismatch');
  expect((await db.query<{status:string}>("SELECT * FROM public.finish_task_refund_internal($1,'pay_example',0,'usd',NULL)",[r.id])).rows[0].status).toBe('processing');
  expect((await db.query<{status:string}>("SELECT * FROM public.finish_task_refund_internal($1,'pay_example',500,'usd',NULL)",[r.id])).rows[0].status).toBe('completed');
  expect((await db.query<{status:string}>("SELECT * FROM public.finish_task_refund_internal($1,'pay_example',0,'usd','stale failure')",[r.id])).rows[0].status).toBe('completed');
});
it('prevents other staff from changing or deleting either owner role, but permits the owner', async () => {
  await asUser(support, 'postgres');
  await expect(db.query("UPDATE public.user_team_roles SET team_role='support' WHERE user_id=$1",[owner])).rejects.toThrow('Only the primary owner');
  await expect(db.query('DELETE FROM public.user_roles WHERE user_id=$1',[owner])).rejects.toThrow('Only the primary owner');
  await asUser(owner,'postgres'); await db.query("UPDATE public.user_roles SET role='worker' WHERE user_id=$1",[owner]);
  expect((await db.query<{role:string}>('SELECT role FROM public.user_roles WHERE user_id=$1',[owner])).rows[0].role).toBe('worker');
});
it('prevents other staff profile changes and any owner deletion or ownership reassignment', async () => {
  await asUser(support,'postgres'); await expect(db.query("UPDATE public.profiles SET name='Changed' WHERE user_id=$1",[owner])).rejects.toThrow('Only the primary owner');
  await asUser(owner,'postgres'); await expect(db.query('DELETE FROM public.profiles WHERE user_id=$1',[owner])).rejects.toThrow('cannot be removed');
  await expect(db.query('UPDATE public.platform_owner SET user_id=$1',[support])).rejects.toThrow('cannot be reassigned');
});
it('rejects missing and nonfinite webhook funding amounts', async () => {
  await asUser('', 'postgres');
  await expect(db.query("SELECT public.confirm_task_payment_internal(NULL,NULL,'whop:pay_example',NULL)")).rejects.toThrow('Valid Whop funding');
  await expect(db.query("SELECT public.confirm_task_payment_internal(NULL,'NaN','whop:pay_example',NULL)")).rejects.toThrow('Valid Whop funding');
});it('lets a rating from another member refresh the owner\'s rating average, and nothing else', async () => {
  await asUser(support,'postgres'); await db.query('UPDATE public.profiles SET rating_avg=4.5 WHERE user_id=$1',[owner]);
  expect(Number((await db.query<{rating_avg:string}>('SELECT rating_avg FROM public.profiles WHERE user_id=$1',[owner])).rows[0].rating_avg)).toBe(4.5);
  await expect(db.query("UPDATE public.profiles SET rating_avg=5, name='Changed' WHERE user_id=$1",[owner])).rejects.toThrow('Only the primary owner');
});
