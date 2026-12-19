import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';

const client = '00000000-0000-4000-8000-000000000001', worker = '00000000-0000-4000-8000-000000000002';
let db: PGlite;
const uid = (id: string) => db.query("SELECT set_config('app.uid',$1,false)", [id]);
type Row = { [key: string]: string | number | null };
const one = async (q: string, args: unknown[] = []) => (await db.query<Row>(q,args)).rows[0];
const make = async (status = 'locked', amount = 50) => {
 const task = await one("INSERT INTO tasks(client_id,locked_by,title,status,revision_note) VALUES($1,$2,'Editing',$3,'New changes') RETURNING id", [client,worker,status]);
 return (await one("INSERT INTO task_extra_charges(task_id,extra_charge_amount,description) VALUES($1,$2,'More editing') RETURNING id", [task.id,amount])).id as string;
};
const prepare = (id: string, origin = 'https://frustfreeops.com') => db.query('SELECT (prepare_extra_charge_checkout($1,$2)).*',[id,origin]);
const checkout = (id: string) => db.query("UPDATE task_extra_charge_payments SET checkout_id='checkout-'||charge_id,checkout_url='https://whop.com/pay' WHERE charge_id=$1",[id]);
const settle = (id: string, amount = 54, reference = 'whop:pay_Test1', currency = 'usd', config = `checkout-${id}`) => db.query('SELECT settle_extra_charge_internal($1,$2,$3,$4,$5)',[id,amount,reference,config,currency]);
const payment = (id: string) => one('SELECT * FROM task_extra_charge_payments WHERE charge_id=$1',[id]);
beforeAll(async () => {
 db = new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
 CREATE FUNCTION is_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
 CREATE FUNCTION preserve_audit_evidence() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Evidence cannot be deleted'; END $$;
 CREATE FUNCTION ring_users() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$;
 CREATE FUNCTION task_marketplace_fee(p numeric) RETURNS numeric LANGUAGE sql IMMUTABLE AS $$ SELECT CASE WHEN p<20 THEN greatest(1,round(p*.10,2)) WHEN p<100 THEN round(p*.08,2) WHEN p<500 THEN round(p*.06,2) ELSE round(p*.05,2) END $$;
 CREATE TABLE profiles(user_id uuid PRIMARY KEY,wallet_balance numeric DEFAULT 0,access_revoked boolean DEFAULT false);
 CREATE TABLE tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,locked_by uuid,title text,status text,revision_note text);
 CREATE TABLE task_extra_charges(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid REFERENCES tasks(id),extra_charge_amount numeric,description text,status text DEFAULT 'pending',decided_at timestamptz,decided_by uuid);
 INSERT INTO profiles(user_id) VALUES('${client}'),('${worker}');`);
 await db.exec(readFileSync('.lovable/sql/extra_charge_checkout.sql','utf8'));
 await uid(client);
},30000);
afterAll(async () => { await db?.close(); });
it('approval starts payment, but never fabricates a paid charge or wallet credit', async () => {
 const id = await make(); await prepare(id);
 const p = await payment(id);
 expect(Number(p.gross_amount)).toBe(50); expect(Number(p.client_fee)).toBe(4); expect(Number(p.total_amount)).toBe(54);
 expect(p.paid_at).toBeNull(); expect(p.credited_at).toBeNull();
 expect((await one('SELECT status FROM task_extra_charges WHERE id=$1',[id])).status).toBe('approved');
});
it('only the client can approve and launch payment', async () => {
 const id = await make(); await uid(worker);
 await expect(prepare(id)).rejects.toThrow('Extra charge not found');
 await uid(client); expect((await one('SELECT status FROM task_extra_charges WHERE id=$1',[id])).status).toBe('pending');
});
it('declined extra charges cannot be paid', async () => {
 const id = await make(); await db.query('SELECT decide_extra_charge($1,false)',[id]);
 await expect(prepare(id)).rejects.toThrow('not awaiting payment');
});
it('retries keep the same amount and return origin', async () => {
 const id = await make(); await prepare(id); await prepare(id,'https://other-preview.lovable.app');
 expect((await payment(id)).checkout_origin).toBe('https://frustfreeops.com');
});
it.each([[53,'usd',null],[54,'eur',null],[54,'usd','wrong-checkout']])('refuses mismatched amount, currency or checkout (%s %s %s)', async (amount,currency,config) => {
 const id = await make(); await prepare(id); await checkout(id);
 await expect(settle(id,amount,currency === 'eur' ? 'whop:pay_Eur' : 'whop:pay_Bad',currency,config ?? `checkout-${id}`)).rejects.toThrow('does not match');
 expect((await payment(id)).paid_at).toBeNull();
});
it('holds paid revision funds until project completion, then credits once without changing the base price', async () => {
 const id = await make(); await prepare(id); await checkout(id); await settle(id,54,'whop:pay_Revision');
 expect((await payment(id)).paid_at).not.toBeNull(); expect((await payment(id)).credited_at).toBeNull();
 const before = Number((await one('SELECT wallet_balance FROM profiles WHERE user_id=$1',[worker])).wallet_balance);
 await db.query("UPDATE tasks SET status='approved' WHERE id=(SELECT task_id FROM task_extra_charges WHERE id=$1)",[id]);
 expect(Number((await one('SELECT wallet_balance FROM profiles WHERE user_id=$1',[worker])).wallet_balance)-before).toBe(46);
 await settle(id,54,'whop:pay_Revision');
 expect(Number((await one('SELECT wallet_balance FROM profiles WHERE user_id=$1',[worker])).wallet_balance)-before).toBe(46);
});
it('credits an already-completed project once after verified payment and flags a second payment', async () => {
 const id = await make('approved'); await prepare(id); await checkout(id);
 const before = Number((await one('SELECT wallet_balance FROM profiles WHERE user_id=$1',[worker])).wallet_balance);
 await settle(id,54,'whop:pay_Completed'); await settle(id,54,'whop:pay_Completed');
 expect(Number((await one('SELECT wallet_balance FROM profiles WHERE user_id=$1',[worker])).wallet_balance)-before).toBe(46);
 await expect(settle(id,54,'whop:pay_Duplicate')).rejects.toThrow('second payment');
 await expect(prepare(id)).rejects.toThrow('already been paid');
});
it('protects settlement from browser callers and payment records from deletion', async () => {
 const grants = await db.query<{can_settle:boolean;can_update:boolean}>("SELECT has_function_privilege('authenticated','settle_extra_charge_internal(uuid,numeric,text,text,text)','EXECUTE') AS can_settle,has_table_privilege('authenticated','task_extra_charge_payments','UPDATE') AS can_update");
 expect(grants.rows[0]).toEqual({can_settle:false,can_update:false});
 const id=await make(); await prepare(id);
 await expect(db.query('DELETE FROM task_extra_charge_payments WHERE charge_id=$1',[id])).rejects.toThrow('Evidence cannot be deleted');
});
it('rejects an extra amount below the existing minimum worker fee before changing approval', async () => {
 const id = await make('locked',0.5);
 await expect(prepare(id)).rejects.toThrow('minimum worker fee');
 expect((await one('SELECT status FROM task_extra_charges WHERE id=$1',[id])).status).toBe('pending');
});
it('includes only confirmed extra payments in spending and only credited extra work in lifetime earnings', async () => {
 const rc='00000000-0000-4000-8000-000000000081', rw='00000000-0000-4000-8000-000000000082';
 await db.exec(`CREATE TYPE app_role AS ENUM('client','worker');
 CREATE FUNCTION active_role(u uuid) RETURNS public.app_role LANGUAGE sql AS $$ SELECT CASE WHEN u IN ('${worker}'::uuid,'${rw}'::uuid) THEN 'worker'::public.app_role ELSE 'client'::public.app_role END $$;
 CREATE FUNCTION public_worker_rating(uuid) RETURNS numeric LANGUAGE sql AS $$ SELECT 0::numeric $$;
 CREATE FUNCTION rating_is_visible(text,timestamptz) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
 CREATE FUNCTION require_client_tools() RETURNS uuid LANGUAGE sql AS $$ SELECT auth.uid() $$;
 ALTER TABLE tasks ADD COLUMN category text DEFAULT 'Design',ADD COLUMN approved_price numeric,ADD COLUMN price numeric DEFAULT 100,ADD COLUMN platform_fee numeric DEFAULT 6,ADD COLUMN protection_fee numeric DEFAULT 0,ADD COLUMN paid_at timestamptz,ADD COLUMN received_payment_amount numeric,ADD COLUMN received_payment_currency text,ADD COLUMN payment_reference text,ADD COLUMN pricing_type text DEFAULT 'fixed',ADD COLUMN hourly_charge_status text;
 CREATE TABLE ratings(ratee_id uuid,status text,created_at timestamptz,quality_of_work numeric,timely_delivery numeric,communication numeric,professionalism_reliability numeric,technical_competence numeric);
 CREATE TABLE earnings_ledger(task_id uuid,worker_id uuid,amount numeric,created_at timestamptz DEFAULT now());
 CREATE TABLE task_refunds(id uuid DEFAULT gen_random_uuid(),task_id uuid,client_id uuid,amount numeric,status text,currency text,payment_id text,completed_at timestamptz,provider_reference text);
 INSERT INTO profiles(user_id) VALUES('${rc}'),('${rw}');`);
 await db.exec(readFileSync('.lovable/sql/extra_charge_reporting.sql','utf8'));
 const t=await one("INSERT INTO tasks(client_id,locked_by,title,status,paid_at,received_payment_amount,received_payment_currency,payment_reference) VALUES($1,$2,'Report project','approved',now(),106,'USD','whop:pay_Base') RETURNING id",[rc,rw]);
 await db.query('INSERT INTO earnings_ledger(task_id,worker_id,amount) VALUES($1,$2,100)',[t.id,rw]);
 await db.query("INSERT INTO task_refunds(task_id,client_id,amount,status,currency,payment_id,completed_at) VALUES($1,$2,5,'completed','usd','pay_Base',now())",[t.id,rc]);
 const c=await one("INSERT INTO task_extra_charges(task_id,extra_charge_amount,description) VALUES($1,50,'Extra report work') RETURNING id",[t.id]);
 await uid(rc); await prepare(String(c.id)); await checkout(String(c.id));
 const unpaid=await one('SELECT my_track_record() AS r');
 expect((unpaid.r as unknown as {total_spent:number}).total_spent).toBe(101);
 await settle(String(c.id),54,'whop:pay_Report');
 const spent=(await db.query<{r:{total_spent:number}}>('SELECT my_track_record() AS r')).rows[0].r;
 expect(spent.total_spent).toBe(155);
 const transactions=(await db.query<{r:{id:string;amount:number}[]}>('SELECT client_spending_records() AS r')).rows[0].r;
 expect(transactions.filter(r=>r.id.startsWith('extra:'))).toHaveLength(1);
 expect(transactions.reduce((sum,r)=>sum+Number(r.amount),0)).toBe(155);
 await uid(rw);
 const earned=(await db.query<{r:{lifetime_earnings:number}}>('SELECT my_track_record() AS r')).rows[0].r;
 expect(earned.lifetime_earnings).toBe(146);
 await uid(client);
});
