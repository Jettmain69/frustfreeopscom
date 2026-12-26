import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
let d:PGlite;
const c='11111111-1111-4111-8111-111111111111', w='22222222-2222-4222-8222-222222222222',old='33333333-3333-4333-8333-333333333333';
const scalar=async<T>(s:string,a:unknown[]=[])=> (await d.query<{v:T}>(s,a)).rows[0].v;
const enable=(on:boolean)=>d.query("UPDATE whop_production_control SET money_enabled=$1,approved_at=CASE WHEN $1 THEN now() END,approval_note='Isolated local test approval'",[on]);
beforeAll(async()=>{
 d=new PGlite();await d.exec(readFileSync('src/test/hourly/fixture.sql','utf8'));
 await d.exec(`CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT coalesce(current_setting('test.role',true),'service_role') $$;
 CREATE TABLE payout_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),worker_id uuid,amount numeric,status text DEFAULT 'pending');
 CREATE TABLE payout_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),payout_request_id uuid,worker_id uuid,amount numeric);
 CREATE TABLE hourly_projects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,budget numeric);
 CREATE TABLE hourly_assignments(task_id uuid,project_id uuid,worker_id uuid);
 CREATE TABLE hourly_payments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,amount numeric,client_fee numeric,state text DEFAULT 'pending',reference text);
 CREATE TABLE task_extra_charges(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid);
 CREATE FUNCTION credit_approved_task_wallet() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
 CREATE FUNCTION credit_completed_extra_charges() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
 CREATE FUNCTION create_paid_task_internal(_post_id uuid,_amount numeric,_reference text) RETURNS uuid LANGUAGE plpgsql AS $$ BEGIN RETURN _post_id; END $$;
 CREATE FUNCTION confirm_task_payment_internal(_task_id uuid,_amount numeric,_reference text,_actor uuid) RETURNS void LANGUAGE plpgsql AS $$ BEGIN RETURN; END $$;
 CREATE FUNCTION settle_hourly_task_internal(_task_id uuid,_amount numeric,_reference text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN RETURN; END $$;
 CREATE FUNCTION settle_hourly_payment(_id uuid,_amount numeric,_reference text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN RETURN; END $$;
 CREATE FUNCTION settle_extra_charge_internal(_charge_id uuid,_amount numeric,_reference text,_checkout_id text,_currency text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN RETURN; END $$;
 CREATE FUNCTION credit_extra_charge_internal(_charge_id uuid) RETURNS void LANGUAGE plpgsql AS $$ BEGIN RETURN; END $$;
 CREATE FUNCTION begin_hourly_payment(_id uuid,_user uuid) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN '{}'; END $$;
 CREATE FUNCTION begin_hourly_charge_internal(_task_id uuid,_client_id uuid) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN '{}'; END $$;
 CREATE FUNCTION my_track_record() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
 CREATE FUNCTION client_spending_records() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
 CREATE FUNCTION connecting_earning(_id uuid) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;`);
 await d.query("INSERT INTO profiles(user_id,name,email,wallet_balance,whop_account_id,whop_account_environment,whop_verification_status,identity_verification_status,payment_method_on_file,plan,whop_membership_id) VALUES($1,'Client','client@example.test',0,NULL,'sandbox','not_started','unverified',true,'pro','mem_Old'),($2,'Worker','worker@example.test',8830,'biz_Old','sandbox','approved','verified',false,'free',NULL)",[c,w]);
 await d.query("INSERT INTO tasks(id,client_id,title,description,category,price,approved_price,platform_fee,paid_at,payment_reference) VALUES($1,$2,'Old task','Old brief','Design',90,90,7.2,now(),'whop:pay_Old')",[old,c]);
 await d.query("INSERT INTO earnings_ledger(worker_id,task_id,amount) VALUES($1,$2,8830)",[w,old]);
 await d.exec(readFileSync('drizzle/migrations/0173_whop_live_financial_isolation.sql','utf8'));
 await d.exec(readFileSync('drizzle/migrations/0174_whop_live_settlement_guards.sql','utf8'));
 // Model explicit Postgres default grants independently of the PUBLIC role.
 await d.exec(`GRANT EXECUTE ON FUNCTION public.claim_whop_event(text,text,timestamptz,text),
   public.finish_whop_event(text,boolean), public.claim_whop_payment(text,text,uuid),
   public.financial_record_is_live(text,uuid), public.require_live_money()
   TO anon, authenticated;`);
 const grants = readFileSync('drizzle/migrations/0184_whop_service_function_grants.sql','utf8');
 await d.exec(grants);
 await d.exec(grants);
},30000);
afterAll(async()=>d?.close());
describe('Production isolation',()=>{
 it('keeps users, projects and immutable legacy earnings but removes live balances/cards/test subscriptions',async()=>{expect(await scalar('SELECT count(*)::int v FROM profiles')).toBe(2);expect(await scalar('SELECT sum(wallet_balance)::float v FROM profiles')).toBe(0);expect(await scalar('SELECT count(*)::int v FROM tasks')).toBe(1);expect(await scalar('SELECT count(*)::int v FROM earnings_ledger')).toBe(1);expect(await scalar("SELECT count(*)::int v FROM profiles WHERE payment_method_on_file OR whop_membership_id IS NOT NULL")).toBe(0);expect(await scalar("SELECT (snapshot->>'wallet_balance')::float v FROM whop_legacy_profiles WHERE user_id=$1",[w])).toBe(8830);});
 it('starts money movements disabled even for staff',async()=>{expect(await scalar('SELECT live_money_enabled() v')).toBe(false);await expect(d.query("UPDATE profiles SET wallet_balance=10 WHERE user_id=$1",[w])).rejects.toThrow('paused');});
 it('cannot modify legacy financial evidence',async()=>{await expect(d.query('UPDATE whop_legacy_profiles SET snapshot=\'{}\'')).rejects.toThrow('Permanent audit');await expect(d.query("UPDATE tasks SET financial_environment='live' WHERE id=$1",[old])).rejects.toThrow('immutable');});
 it('never credits a historical task after enabling live payments',async()=>{await enable(true);await expect(d.query("INSERT INTO earnings_ledger(worker_id,task_id,amount) VALUES($1,$2,10)",[w,old])).rejects.toThrow('quarantined');await enable(false);});
 it('allows new unfunded live drafts without moving money',async()=>{const id=await scalar<string>("INSERT INTO tasks(client_id,title,description,category) VALUES($1,'Live brief','Real brief','Design') RETURNING id v",[c]);expect(await scalar('SELECT financial_environment v FROM tasks WHERE id=$1',[id])).toBe('live');await expect(d.query("UPDATE tasks SET paid_at=now(),payment_reference='whop:pay_Test' WHERE id=$1",[id])).rejects.toThrow('paused');});
 it('requires a provider reference even after founder approval',async()=>{await enable(true);await expect(d.query("INSERT INTO tasks(client_id,title,description,category,paid_at,payment_reference) VALUES($1,'Unauthorised funding','Brief','Design',now(),'whop:pay_Missing')",[c])).rejects.toThrow('verified live provider');await enable(false);});
 it('guards exact amounts and refuses a second settled reference',async()=>{await enable(true);const id=await scalar<string>("INSERT INTO hourly_payments(task_id,amount,client_fee) VALUES((SELECT id FROM tasks WHERE financial_environment='live' LIMIT 1),90,7.2) RETURNING id v");await expect(d.query("SELECT settle_hourly_payment($1,97.21,'whop:pay_Exact')",[id])).rejects.toThrow('amount');await d.query("SELECT settle_hourly_payment($1,97.2,'whop:pay_Exact')",[id]);await d.query("UPDATE hourly_payments SET state='paid',reference='whop:pay_Exact' WHERE id=$1",[id]);await expect(d.query("SELECT settle_hourly_payment($1,97.2,'whop:pay_Second')",[id])).rejects.toThrow('second payment');await enable(false);});
 it('deduplicates delivery leases and permits failed retries, not altered payloads',async()=>{expect(await scalar("SELECT claim_whop_event('fixture','payment.succeeded',now(),'hash') v")).toBe(true);expect(await scalar("SELECT claim_whop_event('fixture','payment.succeeded',now(),'hash') v")).toBe(false);await d.query("SELECT finish_whop_event('fixture',false)");expect(await scalar("SELECT claim_whop_event('fixture','payment.succeeded',now(),'hash') v")).toBe(true);await d.query("SELECT finish_whop_event('fixture',true)");expect(await scalar("SELECT claim_whop_event('fixture','payment.succeeded',now(),'hash') v")).toBe(false);await expect(d.query("SELECT claim_whop_event('fixture','payment.succeeded',now(),'changed')")).rejects.toThrow('identity mismatch');});
 it('does not reuse one payment for two destinations',async()=>{await enable(true);await d.query("SELECT claim_whop_payment('whop:pay_Unique','task',$1)",[old]);await d.query("SELECT claim_whop_payment('whop:pay_Unique','task',$1)",[old]);await expect(d.query("SELECT claim_whop_payment('whop:pay_Unique','task',$1)",[c])).rejects.toThrow('another transaction');await enable(false);});
 it('denies browser writes to approval, archives and delivery records',async()=>{for(const table of ['whop_production_control','whop_legacy_profiles','whop_event_receipts','whop_payment_references'])expect(await scalar("SELECT has_table_privilege('authenticated',$1,'UPDATE') v",[table])).toBe(false);});
 it('rejects sandbox KYC even if the old account was approved',async()=>{await d.query("INSERT INTO user_roles(user_id,role) VALUES($1,'worker')",[w]);expect(await scalar('SELECT worker_payout_verified($1) v',[w])).toBe(false);});
});

it.each(['anon', 'authenticated', 'service_role'])('limits financial helpers and preserves the status RPC for %s', async role => {
  const { rows } = await d.query<{ allowed: boolean }>(
    `SELECT has_function_privilege($1::name, signature::regprocedure, 'EXECUTE') AS allowed
       FROM unnest(ARRAY['public.claim_whop_event(text,text,timestamptz,text)',
         'public.finish_whop_event(text,boolean)', 'public.claim_whop_payment(text,text,uuid)',
         'public.financial_record_is_live(text,uuid)', 'public.require_live_money()']) AS signature`,
    [role],
  );
  expect(rows).toHaveLength(5);
  expect(rows.every(row => row.allowed === (role === 'service_role'))).toBe(true);
  expect(await scalar("SELECT has_function_privilege($1::name,'public.live_money_enabled()','EXECUTE') v", [role])).toBe(true);
});
