import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';

const client = '00000000-0000-4000-8000-000000000001';
const worker = '00000000-0000-4000-8000-000000000002';
const skilled = '00000000-0000-4000-8000-000000000003';
const unrelated = '00000000-0000-4000-8000-000000000004';
const admin = '00000000-0000-4000-8000-000000000005';
const pending = '00000000-0000-4000-8000-000000000006';
let db: PGlite;
const migration = (name: string) => readFileSync(new URL(`../../drizzle/migrations/${name}.sql`, import.meta.url), 'utf8');
async function asUser(id: string) {
  await db.exec('RESET ROLE');
  await db.query("SELECT set_config('app.user_id',$1,false)", [id]);
  await db.exec('SET ROLE authenticated');
}
async function post(premium = true, category = 'Design', tags = ['Excel']) {
  await asUser(client);
  return (await db.query<{ id: string; premium: boolean; status: string }>("SELECT * FROM public.submit_task_placement('Test placement','Complete the deliverable',$1,700,900,now()+interval '7 days',$2,$3)",[category,premium,tags])).rows[0];
}
async function approve(id: string) {
  await asUser(admin);
  await db.query("SELECT public.admin_review_task_pricing($1,'approve',800,NULL)",[id]);
}


beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
      GRANT USAGE ON SCHEMA auth TO authenticated;
      CREATE TYPE public.app_role AS ENUM('client','worker');
      CREATE TYPE public.task_status AS ENUM('pending_price_review','needs_client_revision','declined','open','locked','submitted','approved','disputed','resolved');
      CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,name text,rating_avg numeric DEFAULT 0,verification_status text DEFAULT 'unverified',whop_account_id text,whop_verification_status text DEFAULT 'not_started',work_categories text[] DEFAULT '{}',skills text[] DEFAULT '{}');
      GRANT SELECT ON public.profiles TO authenticated;
      CREATE TABLE public.user_roles(user_id uuid,role public.app_role);
      GRANT SELECT ON public.user_roles TO authenticated;
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,description text,category text,price numeric DEFAULT 1,status public.task_status,locked_by uuid,locked_at timestamptz,lock_expires_at timestamptz,deadline timestamptz,min_price numeric,max_price numeric,approved_price numeric,pricing_review_comment text,pricing_reviewed_by uuid,pricing_reviewed_at timestamptz);
      ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
      GRANT SELECT ON public.tasks TO authenticated;
      CREATE POLICY "Clients and workers can view eligible tasks" ON public.tasks FOR SELECT TO authenticated USING(true);
      CREATE TABLE public.task_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,sender_id uuid,sender_name text,body text,contact_flagged boolean,flag_reasons text[],created_at timestamptz DEFAULT now());
      ALTER TABLE public.task_messages ENABLE ROW LEVEL SECURITY;
      GRANT SELECT ON public.task_messages TO authenticated;
      CREATE POLICY "Participants and admins read task messages" ON public.task_messages FOR SELECT TO authenticated USING(true);
      CREATE TABLE public.task_assignments(task_id uuid,worker_id uuid);
      CREATE FUNCTION public.assignment_on_lock() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.locked_by IS NOT NULL AND NEW.locked_by IS DISTINCT FROM OLD.locked_by THEN INSERT INTO public.task_assignments VALUES(NEW.id,NEW.locked_by); END IF; RETURN NEW; END $$;
      CREATE TRIGGER assignment_on_lock AFTER UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.assignment_on_lock();
      CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT auth.uid()='${admin}'::uuid $$;
      CREATE FUNCTION public.can_read_task_thread(_task_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT EXISTS(SELECT 1 FROM public.tasks WHERE id=_task_id AND client_id=(SELECT auth.uid())) OR EXISTS(SELECT 1 FROM public.task_assignments WHERE task_id=_task_id AND worker_id=(SELECT auth.uid())) $$;
      CREATE FUNCTION public.release_expired_locks() RETURNS integer LANGUAGE sql AS $$ SELECT 0 $$;
      CREATE FUNCTION public.message_contact_flags(text) RETURNS text[] LANGUAGE sql AS $$ SELECT '{}'::text[] $$;
      CREATE FUNCTION public.preserve_audit_evidence() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Evidence cannot be deleted'; END $$;
      INSERT INTO public.profiles(user_id,name,rating_avg,verification_status,whop_account_id,whop_verification_status,work_categories,skills) VALUES
      ('${client}','Client',0,'unverified',NULL,'not_started','{}','{}'),
      ('${worker}','Category worker',4.3,'verified','test','approved',ARRAY['Design'],'{}'),
      ('${skilled}','Skill worker',4.9,'verified','test','approved',ARRAY['Data Entry'],ARRAY[' EXCEL ']),
      ('${unrelated}','Unrelated',5,'verified','test','approved',ARRAY['Translation'],'{}'),
      ('${pending}','Pending payout',4.7,'unverified',NULL,'not_started',ARRAY['Design'],'{}');
      INSERT INTO public.user_roles VALUES('${client}','client'),('${worker}','worker'),('${skilled}','worker'),('${unrelated}','worker'),('${pending}','worker');
    `);
    const pricing = migration('0020_task_pricing_review_workflow');
    await db.exec(pricing.slice(pricing.indexOf('CREATE OR REPLACE FUNCTION public.submit_task_for_pricing'), pricing.indexOf('REVOKE ALL ON FUNCTION')));
    await db.exec(migration('0022_task_negotiation_workflow'));
    await db.exec(migration('0023_premium_membership_access'));
    await db.exec(migration('0025_premium_placement_worker_selection'));
    await db.exec(`INSERT INTO public.premium_memberships(user_id,active) VALUES('${client}',true)`);

    await db.exec(`
      ALTER TABLE public.profiles ADD COLUMN email text DEFAULT 'test@example.com', ADD COLUMN country text, ADD COLUMN wallet_balance numeric DEFAULT 0, ADD COLUMN payout_preference text DEFAULT 'weekly';
      CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
      CREATE TABLE public.payout_requests(id uuid DEFAULT gen_random_uuid(),worker_id uuid,amount numeric,payout_preference text);
      CREATE SCHEMA storage;
      CREATE TABLE storage.objects(bucket_id text,name text);
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
      GRANT USAGE ON SCHEMA storage TO authenticated;
      GRANT SELECT,INSERT ON storage.objects TO authenticated;
      CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql AS $$ SELECT string_to_array($1,'/') $$;
    `);
    await db.exec(migration('0028_client_kyc_and_worker_payout_reminders'));
    await db.exec(migration('0029_worker_qualification_stage'));
    await db.exec(migration('0031_identity_verification_and_payout_separation'));

},30000);
afterAll(async () => { await db?.close(); });
async function evidence(user: string) {
  await asUser(user);
  const path = `${user}/${crypto.randomUUID()}.png`;
  await db.query("INSERT INTO storage.objects VALUES('identity-verification',$1)",[path]);
  return (await db.query<{id:string;status:string}>("SELECT * FROM public.submit_identity_verification($1,'Test document')",[path])).rows[0];
}
async function review(id: string, approved = true) {
  await asUser(admin);
  return db.query('SELECT * FROM public.admin_review_identity_verification($1,$2,$3)',[id,approved,approved ? '' : 'Please provide a readable document']);
}
it('defaults all profiles to unverified, including payout-verified workers',async () => {
  await db.exec('RESET ROLE');
  const statuses = (await db.query<{identity_verification_status:string}>('SELECT identity_verification_status FROM public.profiles')).rows;
  expect(statuses.every(p=>p.identity_verification_status==='unverified')).toBe(true);
});
it('requires identity rather than Whop before client posting',async () => {
  await expect(post(false)).rejects.toThrow('Complete identity verification');
  const s = await evidence(client); expect(s.status).toBe('pending_review');
  await expect(post(false)).rejects.toThrow('Complete identity verification');
  await review(s.id);
  expect((await post(false)).status).toBe('pending_price_review');
});
it('requires identity for interest and immediately allows verified pending-qualification workers without payout accounts',async () => {
  const t = await post(false); await approve(t.id);
  await asUser(pending);
  await expect(db.query('SELECT public.start_task_negotiation($1)',[t.id])).rejects.toThrow('Complete identity verification');
  const s = await evidence(pending); await review(s.id);
  await db.exec('RESET ROLE'); await db.query("UPDATE public.profiles SET worker_stage='pending_qualification' WHERE user_id=$1",[pending]);
  await asUser(pending);
  const n = (await db.query<{id:string}>('SELECT * FROM public.start_task_negotiation($1)',[t.id])).rows[0];
  await asUser(client);
  expect((await db.query<{status:string}>('SELECT * FROM public.decide_task_negotiation($1,true)',[n.id])).rows[0].status).toBe('locked');
});
it('matches and selects identity-verified workers without Whop payout verification',async () => {
  const t=await post(); await approve(t.id); await asUser(client);
  const matches=(await db.query<{user_id:string;verified:boolean;payout_verified:boolean}>('SELECT * FROM public.premium_task_workers($1)',[t.id])).rows;
  expect(matches.map(m=>m.user_id)).toEqual([pending]);
  expect(matches[0].verified).toBe(true); expect(matches[0].payout_verified).toBe(false);
  expect((await db.query<{locked_by:string}>('SELECT * FROM public.select_premium_worker($1,$2)',[t.id,pending])).rows[0].locked_by).toBe(pending);
});
it('still blocks withdrawal without payout verification after identity approval',async () => {
  await asUser(pending);
  await expect(db.query('SELECT public.request_withdrawal(1)')).rejects.toThrow('Complete payout verification before withdrawing');
});
it('limits evidence and submissions to owners or admins and prevents self-approval',async () => {
  const s=await evidence(worker);
  await expect(db.query("SELECT public.admin_review_identity_verification($1,true,'')",[s.id])).rejects.toThrow('Admin access required');
  await expect(db.query('SELECT public.admin_identity_verification_queue(0)')).rejects.toThrow('Admin access required');
  await asUser(unrelated);
  expect((await db.query('SELECT * FROM public.identity_verification_submissions WHERE id=$1',[s.id])).rows).toHaveLength(0);
  expect((await db.query("SELECT * FROM storage.objects WHERE name LIKE $1",[worker+'/%'])).rows).toHaveLength(0);
  await expect(db.query("SELECT public.submit_identity_verification($1,'')",[worker+'/fake.png'])).rejects.toThrow('Upload your own');
  await expect(db.query("UPDATE public.profiles SET identity_verification_status='verified' WHERE user_id=$1",[unrelated])).rejects.toThrow('permission denied');
  await asUser(admin);
  expect((await db.query('SELECT * FROM public.identity_verification_submissions WHERE id=$1',[s.id])).rows).toHaveLength(1);
  const queue=(await db.query<{q:{submissions:{id:string}[]}}>('SELECT public.admin_identity_verification_queue(0) q')).rows[0].q;
  expect(queue.submissions.some(row=>row.id===s.id)).toBe(true);
});
it('requires a rejection reason, retains it and allows resubmission with only one pending submission',async () => {
  await asUser(worker);
  const s=(await db.query<{id:string}>("SELECT id FROM public.identity_verification_submissions WHERE status='pending_review'")).rows[0];
  await asUser(admin);
  await expect(db.query("SELECT public.admin_review_identity_verification($1,false,'')",[s.id])).rejects.toThrow('Add a rejection reason');
  await review(s.id,false); await asUser(worker);
  expect((await db.query<{rejection_reason:string}>('SELECT rejection_reason FROM public.identity_verification_submissions WHERE id=$1',[s.id])).rows[0].rejection_reason).toBe('Please provide a readable document');
  const resub=await evidence(worker);
  await expect(db.query("SELECT public.submit_identity_verification($1,'')",[worker+'/duplicate.png'])).rejects.toThrow('already pending');
  await review(resub.id);
  await expect(review(resub.id)).rejects.toThrow('already been reviewed');
});
it('uses exactly three evenly spaced periods in 28, 29, 30 and 31-day months',async () => {
  await asUser(admin);
  for (const [month,days,expected] of [['2026-02-01',28,['2026-02-01','2026-02-10','2026-02-19']],['2028-02-01',29,['2028-02-01','2028-02-10','2028-02-20']],['2026-11-01',30,['2026-11-01','2026-11-11','2026-11-21']],['2026-12-01',31,['2026-12-01','2026-12-11','2026-12-21']]] as const) {
    const periods=(await db.query<{d:string}>("SELECT DISTINCT public.payout_reminder_period($1::date+n)::text d FROM generate_series(0,$2::int-1) n ORDER BY d",[month,days])).rows.map(r=>r.d);
    expect(periods).toEqual(expected);
  }
});
it('deduplicates payout reminders per monthly period and stops after payout approval',async () => {
  await asUser(pending); await db.exec('SELECT public.sync_verification_reminder(); SELECT public.sync_verification_reminder()');
  expect((await db.query('SELECT * FROM public.verification_reminders')).rows).toHaveLength(1);
  await db.exec('RESET ROLE'); await db.query("UPDATE public.profiles SET whop_account_id='test',whop_verification_status='approved' WHERE user_id=$1",[pending]);
  await asUser(pending); await db.exec('SELECT public.sync_verification_reminder()');
  expect((await db.query('SELECT * FROM public.verification_reminders')).rows).toHaveLength(1);
});
