import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeEach, expect, it } from 'vitest';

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
async function post(premium = false, category = 'Design', tags = ['Excel']) {
  await asUser(client);
  return (await db.query<{ id: string; premium: boolean; status: string }>("SELECT * FROM public.submit_task_placement('Test placement','Complete the deliverable',$1,700,900,now()+interval '7 days',$2,$3)",[category,premium,tags])).rows[0];
}
async function approve(id: string) {
  await asUser(admin);
  await db.query("SELECT public.admin_review_task_pricing($1,'approve',800,NULL)",[id]);
}


beforeEach(async () => {
    await db?.close();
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
    await db.exec(`
      ALTER TABLE public.tasks ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
      ALTER TYPE public.task_status ADD VALUE 'payment_due';
      CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT auth.uid()='${admin}'::uuid $$;
      CREATE FUNCTION public.admin_users(_search text DEFAULT '',_role text DEFAULT 'all',_verification text DEFAULT 'all',_sort text DEFAULT 'newest',_page integer DEFAULT 0,_export boolean DEFAULT false) RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT jsonb_agg(x) FROM (SELECT coalesce(p.rating_avg,0) AS rating_avg FROM public.profiles p) x $$;
      INSERT INTO public.profiles(user_id,name) VALUES('${admin}','Test admin');
    `);
    await db.exec(migration('0032_free_pro_plans_and_monthly_task_limits'));
    await db.exec(migration('0033_pro_direct_selection_notifications'));
    await db.exec("UPDATE public.profiles SET identity_verification_status='verified'");


},30000);

afterAll(async () => { await db?.close(); });
async function seedTask(price: number, date = "now()", status = 'open', owner = client) {
  await db.exec('RESET ROLE');
  return (await db.query<{id:string}>(`INSERT INTO public.tasks(client_id,title,description,category,price,approved_price,min_price,max_price,status,deadline,created_at) VALUES($1,'Plan fixture','Test plan rules','Design',$2,$2,1,1000,$3,now()+interval '7 days',${date}) RETURNING id`,[owner,price,status])).rows[0].id;
}
async function pro(id = client) {
  await asUser(admin); await db.query("SELECT public.admin_set_plan($1,'pro')",[id]);
}
async function feed(user = worker) {
  await asUser(user);
  return (await db.query<{f:{tasks:{id:string;approved_price:number}[];hidden_high_value_count:number;config:{high_value_threshold:number}}}>('SELECT public.worker_task_feed() f')).rows[0].f;
}
it('defaults every profile to free and restricts plan changes to super-admins',async () => {
  await asUser(worker);
  expect((await db.query<{plan:string}>('SELECT plan FROM public.profiles')).rows.every(p=>p.plan==='free')).toBe(true);
  await expect(db.query("SELECT public.admin_set_plan($1,'pro')",[worker])).rejects.toThrow('Super-admins only');
  await expect(db.query("UPDATE public.profiles SET plan='pro' WHERE user_id=$1",[worker])).rejects.toThrow('permission denied');
  await pro(worker); await asUser(worker);
  expect((await db.query<{p:string}>('SELECT public.current_plan() p')).rows[0].p).toBe('pro');
});
it('treats exactly $100 as ordinary and $100.01 as high-value using the single config',async () => {
  const ordinary=await seedTask(100); const high=await seedTask(100.01);
  const result=await feed(); expect(result.config.high_value_threshold).toBe(100);
  expect(result.tasks.map(t=>t.id)).toEqual(expect.arrayContaining([ordinary,high]));
  await asUser(worker);
  const ids=(await db.query<{ids:string[]}>('SELECT public.current_worker_task_ids() ids')).rows[0].ids;
  expect(ids).toEqual([high]);
});
it('free feeds select at most 2 earliest-posted high-value tasks, not the newest',async () => {
  await pro();
  const first=await seedTask(101,"now()-interval '3 days'");
  const second=await seedTask(200,"now()-interval '2 days'");
  const hidden=await seedTask(300,"now()-interval '1 day'");
  const cheap=await seedTask(30);
  const result=await feed();
  expect(result.tasks.map(t=>t.id)).toEqual(expect.arrayContaining([first,second,cheap]));
  expect(result.tasks.some(t=>t.id===hidden)).toBe(false); expect(result.hidden_high_value_count).toBe(1);
  await asUser(worker);
  expect((await db.query('SELECT id FROM public.tasks WHERE id=$1',[hidden])).rows).toHaveLength(0);
  await expect(db.query('SELECT public.start_task_negotiation($1)',[hidden])).rejects.toThrow('Upgrade to Pro');
});
it('free monthly selections stay fixed across reloads, task removal and newly posted tasks',async () => {
  await pro(); const first=await seedTask(150); const second=await seedTask(200);
  await feed();
  await db.exec('RESET ROLE'); await db.query("UPDATE public.tasks SET status='submitted' WHERE id=$1",[first]);
  const newer=await seedTask(250,"now()-interval '5 days'");
  const result=await feed(); expect(result.tasks.map(t=>t.id)).toEqual([second]);
  expect(result.tasks.some(t=>t.id===newer)).toBe(false);
});
it('new UTC calendar months allocate a new fixed selection independently of previous months',async () => {
  await pro(); const first=await seedTask(150); const second=await seedTask(200);
  await db.exec('RESET ROLE');
  await db.query("INSERT INTO public.worker_monthly_task_access(worker_id,month_start,task_ids) VALUES($1,(public.plan_month()-interval '1 month')::date,'{}')",[worker]);
  expect((await feed()).tasks.map(t=>t.id).sort()).toEqual([first,second].sort());
  await asUser(worker); expect((await db.query('SELECT * FROM public.worker_monthly_task_access')).rows).toHaveLength(2);
});
it('Pro workers see every high-value task and free workers cannot mutate allocations',async () => {
  await pro(); const ids=[]; for (let n=0;n<5;n++) ids.push(await seedTask(150+n));
  await pro(worker);
  const result=await feed(); expect(result.tasks).toHaveLength(5); expect(result.hidden_high_value_count).toBe(0);
  await asUser(pending);
  await expect(db.query("INSERT INTO public.worker_monthly_task_access(worker_id,month_start) VALUES($1,public.plan_month())",[pending])).rejects.toThrow('permission denied');
  expect((await db.query('SELECT * FROM public.worker_monthly_task_access WHERE worker_id=$1',[worker])).rows).toHaveLength(0);
});
it('counts payment_due, open and locked toward the free client limit of 3 this month',async () => {
  await seedTask(25,'now()','payment_due'); await seedTask(25,'now()','open'); await seedTask(25,'now()','locked');
  await asUser(client);
  const usage=(await db.query<{u:{active_count:number}}> ('SELECT public.client_plan_usage() u')).rows[0].u;
  expect(usage.active_count).toBe(3);
  await expect(post()).rejects.toThrow('active-task limit');
  await expect(seedTask(25)).rejects.toThrow('3 active tasks');
});
it('completed, declined and previous-month tasks do not count; completion frees a posting slot',async () => {
  for (const state of ['submitted','approved','resolved','declined']) await seedTask(25,'now()',state);
  await seedTask(25,"public.plan_month()-interval '1 day'",'open');
  await asUser(client);
  expect((await db.query<{u:{active_count:number}}> ('SELECT public.client_plan_usage() u')).rows[0].u.active_count).toBe(0);
  const active=await seedTask(25); await seedTask(25); await seedTask(25);
  await expect(post()).rejects.toThrow('active-task limit');
  await db.exec('RESET ROLE'); await db.query("UPDATE public.tasks SET status='approved' WHERE id=$1",[active]);
  expect((await post()).status).toBe('pending_price_review');
});
it('cannot bypass the free client limit by queuing many pending tasks before pricing approval',async () => {
  const pendingTasks=[]; for(let n=0;n<4;n++) pendingTasks.push(await post());
  for(let n=0;n<3;n++) await approve(pendingTasks[n].id);
  await expect(approve(pendingTasks[3].id)).rejects.toThrow('3 active tasks');
  await asUser(client);
  expect((await db.query<{status:string}>('SELECT status FROM public.tasks WHERE id=$1',[pendingTasks[3].id])).rows[0].status).toBe('pending_price_review');
});
it('Pro clients have unlimited task posting and approvals',async () => {
  await pro(); for(let n=0;n<5;n++) { const t=await post(); await approve(t.id); }
  await asUser(client);
  expect((await db.query<{u:{active_count:number}}> ('SELECT public.client_plan_usage() u')).rows[0].u.active_count).toBe(5);
});
it('only Pro clients browse rated workers, sorted by descending rating, without exposing emails',async () => {
  await asUser(client);
  await expect(db.query('SELECT public.browse_rated_workers(0)')).rejects.toThrow('Pro clients only');
  await pro(); await asUser(client);
  const workers=(await db.query<{r:{workers:{user_id:string;rating_avg:number;email?:string}[]}}> ('SELECT public.browse_rated_workers(0) r')).rows[0].r.workers;
  expect(workers.map(w=>w.user_id)).toEqual([unrelated,skilled,pending,worker]);
  expect(workers.every(w=>w.email===undefined)).toBe(true);
});
it('Pro direct selection locks without negotiation, starts the timer and grants worker chat access without Whop',async () => {
  await pro(); const t=await post(); await approve(t.id); await asUser(client);
  const selected=(await db.query<{locked_by:string;status:string;locked_at:Date;lock_expires_at:Date}>('SELECT * FROM public.select_rated_worker($1,$2)',[t.id,pending])).rows[0];
  expect(selected.status).toBe('locked'); expect(selected.locked_by).toBe(pending);
  expect(new Date(selected.lock_expires_at).getTime()-new Date(selected.locked_at).getTime()).toBe(24*3600*1000);
  await asUser(pending);
  expect((await db.query<{allowed:boolean}>('SELECT public.can_read_task_thread($1) allowed',[t.id])).rows[0].allowed).toBe(true);
  await asUser(client); await expect(db.query('SELECT public.select_rated_worker($1,$2)',[t.id,worker])).rejects.toThrow('not available');
});
it('free clients cannot direct-select through either the new or retired RPC',async () => {
  const t=await post(); await approve(t.id); await asUser(client);
  for(const rpc of ['select_rated_worker','select_premium_worker']) await expect(db.query(`SELECT public.${rpc}($1,$2)`,[t.id,worker])).rejects.toThrow('Pro clients only');
});
it('direct selection rejects unverified workers, other clients tasks and active negotiations',async () => {
  await pro(); const t=await post(); await approve(t.id);
  await db.exec('RESET ROLE'); await db.query("UPDATE public.profiles SET identity_verification_status='unverified' WHERE user_id=$1",[pending]);
  await asUser(client); await expect(db.query('SELECT public.select_rated_worker($1,$2)',[t.id,pending])).rejects.toThrow('identity-verified');
  await pro(worker); await asUser(worker); await expect(db.query('SELECT public.select_rated_worker($1,$2)',[t.id,skilled])).rejects.toThrow('Pro clients only');
  await asUser(worker); await db.query('SELECT public.start_task_negotiation($1)',[t.id]);
  await asUser(client); await expect(db.query('SELECT public.select_rated_worker($1,$2)',[t.id,skilled])).rejects.toThrow('not available');
});
it('free client standard negotiation and acceptance remain available for ordinary tasks',async () => {
  const t=await post(); await asUser(admin); await db.query("SELECT public.admin_review_task_pricing($1,'approve',800,NULL)",[t.id]);
  await asUser(worker); const n=(await db.query<{id:string}>('SELECT * FROM public.start_task_negotiation($1)',[t.id])).rows[0];
  await asUser(client); expect((await db.query<{status:string}>('SELECT * FROM public.decide_task_negotiation($1,true)',[n.id])).rows[0].status).toBe('locked');
});
it('rejects retired premium posting and blocks anonymous feeds and plan grants',async () => {
  await expect(post(true)).rejects.toThrow('retired');
  await db.exec('RESET ROLE; SET ROLE anon');
  await expect(db.query('SELECT public.worker_task_feed()')).rejects.toThrow('permission denied');
  await expect(db.query("SELECT public.admin_set_plan($1,'pro')",[worker])).rejects.toThrow('permission denied');
});
