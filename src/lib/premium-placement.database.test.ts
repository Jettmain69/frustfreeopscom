import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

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

describe('premium placement rules', () => {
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
  }, 30000);
  afterAll(async () => { await db?.close(); });

  it('saves the explicit premium flag and keeps standard $700+ tasks standard', async () => {
    const standard = await post(false);
    const premium = await post();
    expect(standard.premium).toBe(false); expect(premium.premium).toBe(true);
    expect(premium.status).toBe('pending_price_review');
    await approve(standard.id);
    await asUser(worker);
    expect((await db.query('SELECT id FROM public.tasks WHERE id=$1',[standard.id])).rows).toHaveLength(1);
  });
  it('notifies every category or tag match only after pricing approval and never exposes premium tasks in the feed', async () => {
    const t = await post();
    await asUser(skilled);
    expect((await db.query('SELECT * FROM public.worker_notifications WHERE task_id=$1',[t.id])).rows).toHaveLength(0);
    await approve(t.id);
    for (const id of [worker,skilled,pending]) {
      await asUser(id);
      expect((await db.query('SELECT * FROM public.worker_notifications WHERE task_id=$1',[t.id])).rows).toHaveLength(1);
      expect((await db.query('SELECT * FROM public.tasks WHERE id=$1',[t.id])).rows).toHaveLength(0);
    }
    await asUser(unrelated);
    expect((await db.query('SELECT * FROM public.worker_notifications WHERE task_id=$1',[t.id])).rows).toHaveLength(0);
  });
  it('returns matching names, ratings, badges and tags sorted by rating descending only to the client', async () => {
    const t = await post(); await approve(t.id); await asUser(client);
    const matches = (await db.query<{ user_id: string; verified: boolean; matched_tags: string[] }>('SELECT * FROM public.premium_task_workers($1)',[t.id])).rows;
    expect(matches.map(w => w.user_id)).toEqual([skilled,pending,worker]);
    expect(matches[0].verified).toBe(true); expect(matches[0].matched_tags).toEqual(['excel']);
    await asUser(worker);
    await expect(db.query('SELECT * FROM public.premium_task_workers($1)',[t.id])).rejects.toThrow('Only the owning client');
  });
  it('normalizes the Content category to signup Content Writing tags', async () => {
    await db.exec('RESET ROLE'); await db.query("UPDATE public.profiles SET work_categories=ARRAY['Content Writing'] WHERE user_id=$1",[unrelated]);
    const t=await post(true,'Content',[]); await approve(t.id); await asUser(client);
    expect((await db.query<{ user_id: string }>('SELECT * FROM public.premium_task_workers($1)',[t.id])).rows.map(w => w.user_id)).toEqual([unrelated]);
  });
  it('final selection locks directly, starts the timer, grants chat access, and prevents a second selection', async () => {
    const t=await post(); await approve(t.id); await asUser(client);
    const selected=(await db.query<{ status: string; locked_by: string; premium_selected_worker_id: string; locked_at: Date; lock_expires_at: Date }>('SELECT * FROM public.select_premium_worker($1,$2)',[t.id,skilled])).rows[0];
    expect(selected.status).toBe('locked'); expect(selected.locked_by).toBe(skilled); expect(selected.premium_selected_worker_id).toBe(skilled);
    expect(selected.lock_expires_at.getTime()-selected.locked_at.getTime()).toBe(86400000);
    expect((await db.query('SELECT * FROM public.task_negotiations WHERE task_id=$1',[t.id])).rows).toHaveLength(0);
    await expect(db.query('SELECT public.select_premium_worker($1,$2)',[t.id,worker])).rejects.toThrow('not awaiting selection');
    await db.query('SELECT public.send_task_message($1,$2)',[t.id,'Welcome to the task']);
    await asUser(skilled);
    expect((await db.query('SELECT * FROM public.tasks WHERE id=$1',[t.id])).rows).toHaveLength(1);
    expect((await db.query('SELECT * FROM public.task_messages WHERE task_id=$1',[t.id])).rows).toHaveLength(1);
    await db.query('SELECT public.send_task_message($1,$2)',[t.id,'I am starting now']);
    expect((await db.query('SELECT * FROM public.worker_notifications WHERE task_id=$1',[t.id])).rows).toHaveLength(2);
  });
  it('rejects unapproved, non-matching, unverified and worker-initiated selections', async () => {
    const t=await post(); await asUser(client);
    await expect(db.query('SELECT public.select_premium_worker($1,$2)',[t.id,worker])).rejects.toThrow('not awaiting selection');
    await approve(t.id); await asUser(client);
    await expect(db.query('SELECT public.select_premium_worker($1,$2)',[t.id,unrelated])).rejects.toThrow('matches the task');
    await expect(db.query('SELECT public.select_premium_worker($1,$2)',[t.id,pending])).rejects.toThrow('payout verification');
    await asUser(worker);
    await expect(db.query('SELECT public.select_premium_worker($1,$2)',[t.id,worker])).rejects.toThrow('Only the task client');
    await expect(db.query('SELECT public.lock_task($1)',[t.id])).rejects.toThrow('final client selection');
    await expect(db.query('SELECT public.start_task_negotiation($1)',[t.id])).rejects.toThrow('Premium projects');
  });
  it('keeps notifications private and lets only their recipient mark them read', async () => {
    const t=await post(); await approve(t.id); await asUser(worker);
    const notification=(await db.query<{ id: string }>('SELECT * FROM public.worker_notifications WHERE task_id=$1',[t.id])).rows[0];
    await asUser(client);
    expect((await db.query('SELECT * FROM public.worker_notifications')).rows).toHaveLength(0);
    await expect(db.query('SELECT public.mark_worker_notification_read($1)',[notification.id])).rejects.toThrow('not found');
    await asUser(worker); await db.query('SELECT public.mark_worker_notification_read($1)',[notification.id]);
    expect((await db.query<{ read_at: Date }>('SELECT * FROM public.worker_notifications WHERE id=$1',[notification.id])).rows[0].read_at).not.toBeNull();
  });
  it('keeps standard tasks on negotiation instead of premium selection', async () => {
    const t=await post(false); await approve(t.id); await asUser(client);
    await expect(db.query('SELECT public.select_premium_worker($1,$2)',[t.id,worker])).rejects.toThrow('not awaiting selection');
    await asUser(worker);
    expect((await db.query<{ status: string }>('SELECT * FROM public.start_task_negotiation($1)',[t.id])).rows[0].status).toBe('active');
  });
});