import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const owner = '00000000-0000-4000-8000-000000000001';
const support = '00000000-0000-4000-8000-000000000002';
const client = '00000000-0000-4000-8000-000000000003';
const worker = '00000000-0000-4000-8000-000000000004';
const worker2 = '00000000-0000-4000-8000-000000000005';
const task = '00000000-0000-4000-8000-0000000000aa';
let db: PGlite;
const as = (id: string) => db.query("SELECT set_config('app.user_id',$1,false)", [id]);
const fn = (sql: string, name: string) => {
  const start = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  if (start < 0) throw new Error(`${name} not found`);
  return sql.slice(start, sql.indexOf('$function$;', start) + '$function$;'.length);
};
const report = (from: string, about: string, taskId: string | null = null, description = '') =>
  db.query("INSERT INTO public.reports(reporter_id,reported_user_id,task_id,reason,description) VALUES ($1,$2,$3,'spam',$4)", [from, about, taskId, description]);

describe('revoking access, cross-role reports, notification clearing and secure links', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
      CREATE TYPE public.app_role AS ENUM ('client','worker');
      CREATE TYPE public.task_status AS ENUM ('open','locked','submitted');
      CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,active_role public.app_role,access_revoked boolean NOT NULL DEFAULT false);
      CREATE TABLE public.platform_owner(singleton boolean PRIMARY KEY,user_id uuid);
      CREATE TABLE public.user_team_roles(user_id uuid PRIMARY KEY,team_role text);
      CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS(SELECT 1 FROM public.user_team_roles WHERE user_id=auth.uid()) $$;
      CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS(SELECT 1 FROM public.user_team_roles WHERE user_id=auth.uid() AND team_role='super_admin') $$;
      CREATE FUNCTION public.active_role(_user_id uuid) RETURNS public.app_role LANGUAGE sql STABLE AS $$ SELECT active_role FROM public.profiles WHERE user_id=_user_id $$;
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,status public.task_status,locked_by uuid,lock_expires_at timestamptz,revision_note text);
      CREATE TABLE public.task_assignments(task_id uuid,worker_id uuid);
      CREATE TABLE public.reports(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),reporter_id uuid,reported_user_id uuid,task_id uuid,reason text,description text NOT NULL);
      CREATE TABLE public.worker_notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),worker_id uuid,task_id uuid,kind text,title text,body text,read_at timestamptz,cleared_at timestamptz,created_at timestamptz DEFAULT now(),UNIQUE(worker_id,task_id,kind));
      CREATE TABLE public.verification_reminders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,read_at timestamptz,cleared_at timestamptz);
      CREATE TABLE public.submissions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,worker_id uuid,deliverable_text text,deliverable_url text,deliverable_file_path text);
      INSERT INTO public.profiles(user_id,active_role) VALUES ('${owner}','client'),('${support}','client'),('${client}','client'),('${worker}','worker'),('${worker2}','worker');
      INSERT INTO public.platform_owner VALUES (true,'${owner}');
      INSERT INTO public.user_team_roles VALUES ('${owner}','super_admin'),('${support}','support');
      INSERT INTO public.tasks(id,client_id,title,status,locked_by) VALUES ('${task}','${client}','Logo','locked','${worker}');
    `);
    const sql = readFileSync(new URL('../../drizzle/migrations/0070_access_revocation_notifications_hidden_tasks_secure_links.sql', import.meta.url), 'utf8');
    for (const name of ['admin_set_user_access', 'block_revoked_account', 'enforce_cross_role_report', 'resurface_notification', 'mark_all_worker_notifications_read', 'clear_all_worker_notifications', 'is_secure_link', 'submit_task_work']) await db.exec(fn(sql, name));
    await db.exec(`
      CREATE TRIGGER block_revoked_account BEFORE INSERT ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.block_revoked_account('client_id');
      CREATE TRIGGER block_revoked_account BEFORE INSERT ON public.reports FOR EACH ROW EXECUTE FUNCTION public.block_revoked_account('reporter_id');
      CREATE TRIGGER enforce_cross_role_report BEFORE INSERT ON public.reports FOR EACH ROW EXECUTE FUNCTION public.enforce_cross_role_report();
      CREATE TRIGGER resurface_notification BEFORE UPDATE ON public.worker_notifications FOR EACH ROW EXECUTE FUNCTION public.resurface_notification();
    `);
  }, 30000);
  afterAll(async () => { await db?.close(); });

  it('lets staff revoke a member, which stops that member posting a task, and restore them', async () => {
    await as(support);
    await db.query('SELECT public.admin_set_user_access($1,true)', [client]);
    await as(client);
    await expect(db.query("INSERT INTO public.tasks(client_id,title,status) VALUES ($1,'New','open')", [client])).rejects.toThrow('access has been revoked');
    await as(support);
    await db.query('SELECT public.admin_set_user_access($1,false)', [client]);
    await as(client);
    await db.query("INSERT INTO public.tasks(client_id,title,status) VALUES ($1,'New','open')", [client]);
  });

  it('only lets staff change access, never for the owner, themselves, or (unless super-admin) another team member', async () => {
    await as(worker);
    await expect(db.query('SELECT public.admin_set_user_access($1,true)', [client])).rejects.toThrow('Admins only');
    await as(support);
    await expect(db.query('SELECT public.admin_set_user_access($1,true)', [owner])).rejects.toThrow('primary owner');
    await expect(db.query('SELECT public.admin_set_user_access($1,true)', [support])).rejects.toThrow('your own access');
    await as(owner);
    await db.query('SELECT public.admin_set_user_access($1,true)', [support]);
    await db.query('SELECT public.admin_set_user_access($1,false)', [support]);
  });

  it('accepts a report without a description between a client and a worker, and refuses worker-on-worker and client-on-client', async () => {
    await as(client); await report(client, worker);
    await as(worker); await report(worker, client);
    await expect(report(worker, worker2)).rejects.toThrow('only report');
    await as(client); await expect(report(client, support)).rejects.toThrow('only report');
  });

  it('always allows the two sides of the same task to report each other', async () => {
    await db.query("UPDATE public.profiles SET active_role='client' WHERE user_id=$1", [worker]);
    await as(client); await report(client, worker, task);
    await db.query("UPDATE public.profiles SET active_role='worker' WHERE user_id=$1", [worker]);
  });

  it('marks all read, clears all, and brings a cleared notification back when it fires again', async () => {
    await db.query("INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES ($1,$2,'worker_assigned','Logo','You were accepted')", [worker, task]);
    await db.query("INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES ($1,$2,'worker_interested','Logo','A worker is interested')", [client, task]);
    await as(worker);
    await db.query('SELECT public.mark_all_worker_notifications_read()');
    const visible = async (who: string) => (await db.query<{ read: boolean }>('SELECT read_at IS NOT NULL AS read FROM public.worker_notifications WHERE worker_id=$1 AND cleared_at IS NULL', [who])).rows;
    expect(await visible(worker)).toEqual([{ read: true }]);
    expect(await visible(client)).toEqual([{ read: false }]);
    await db.query('SELECT public.clear_all_worker_notifications()');
    expect(await visible(worker)).toEqual([]);
    expect(await visible(client)).toHaveLength(1);
    await db.query("INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES ($1,$2,'worker_assigned','Logo','Again') ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now()+interval '1 minute'", [worker, task]);
    expect(await visible(worker)).toEqual([{ read: false }]);
  });

  it('accepts any secure link and rejects others', async () => {
    const ok = async (url: string) => (await db.query<{ ok: boolean }>('SELECT public.is_secure_link($1) AS ok', [url])).rows[0].ok;
    expect(await ok('https://www.dropbox.com/s/abc')).toBe(true);
    expect(await ok('https://drive.google.com/file/d/abc')).toBe(true);
    expect(await ok('http://example.com/file')).toBe(false);
    expect(await ok('https://')).toBe(false);
  });

  it('takes work submitted with only an uploaded file, and refuses work with neither a link nor a file', async () => {
    await as(worker);
    await expect(db.query("SELECT public.submit_task_work($1,'notes',NULL,NULL)", [task])).rejects.toThrow('link to your work or upload a file');
    await expect(db.query("SELECT public.submit_task_work($1,NULL,'http://example.com/x',NULL)", [task])).rejects.toThrow('https://');
    const saved = (await db.query<{ deliverable_file_path: string; deliverable_url: string | null }>('SELECT * FROM public.submit_task_work($1,NULL,NULL,$2)', [task, `${task}/work.zip`])).rows[0];
    expect(saved.deliverable_file_path).toBe(`${task}/work.zip`);
    expect(saved.deliverable_url).toBeNull();
  });
});
