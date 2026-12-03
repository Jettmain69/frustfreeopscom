import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const support = '00000000-0000-4000-8000-000000000002';
const client = '00000000-0000-4000-8000-000000000003';
const worker = '00000000-0000-4000-8000-000000000004';
const outsider = '00000000-0000-4000-8000-000000000005';
const reportId = '00000000-0000-4000-8000-0000000000bb';
let db: PGlite;
const as = (id: string) => db.query("SELECT set_config('app.user_id',$1,false)", [id]);
const fn = (sql: string, name: string) => {
  const start = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  if (start < 0) throw new Error(`${name} not found`);
  return sql.slice(start, sql.indexOf('$function$;', start) + '$function$;'.length);
};
const send = (to: string | null, body: string, kind = 'message', report: string | null = null) =>
  db.query('SELECT public.send_direct_message($1,$2,$3,$4)', [to, body, kind, report]);
const thread = async (member: string | null) => (await db.query<{ t: { messages: { body: string; from_staff: boolean; kind: string; report_code: string | null }[] } }>('SELECT public.direct_thread($1) AS t', [member])).rows[0].t;
const unread = async () => (await db.query<{ n: number }>('SELECT public.direct_message_unread() AS n')).rows[0].n;

describe('private messages between the team and one member', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
      CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,name text,email text,role text,access_revoked boolean NOT NULL DEFAULT false);
      CREATE TABLE public.user_team_roles(user_id uuid PRIMARY KEY,team_role text);
      CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS(SELECT 1 FROM public.user_team_roles WHERE user_id=auth.uid()) $$;
      CREATE FUNCTION public.active_role(_user_id uuid) RETURNS text LANGUAGE sql STABLE AS $$ SELECT role FROM public.profiles WHERE user_id=_user_id $$;
      CREATE TABLE public.reports(id uuid PRIMARY KEY,report_code text,reporter_id uuid,reported_user_id uuid);
      CREATE TABLE public.admin_activity_log(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),admin_id uuid,action_type text,target_type text,target_id uuid,details jsonb);
      INSERT INTO public.profiles(user_id,name,email,role) VALUES ('${support}','Dhruva','s@x.io','client'),('${client}','Cara','c@x.io','client'),('${worker}','Wes','w@x.io','worker'),('${outsider}','Olu','o@x.io','worker');
      INSERT INTO public.user_team_roles VALUES ('${support}','support');
      INSERT INTO public.reports VALUES ('${reportId}','RPT-0001','${client}','${worker}');
    `);
    const sql = readFileSync(new URL('../../drizzle/migrations/0079_staff_direct_messages_and_new_categories.sql', import.meta.url), 'utf8');
    const table = sql.indexOf('CREATE TABLE public.direct_messages');
    await db.exec(sql.slice(table, sql.indexOf(');', table) + 2));
    for (const name of ['send_direct_message', 'direct_thread', 'mark_direct_messages_read', 'direct_message_unread', 'admin_direct_threads']) await db.exec(fn(sql, name));
  }, 30000);
  afterAll(async () => { await db?.close(); });

  it('lets the team warn both the member who reported and the member who was reported, each privately, and logs it', async () => {
    await as(support);
    await send(client, 'Thanks for reporting. We are looking into it.', 'warning', reportId);
    await send(worker, 'You were reported for spam. Please stop.', 'warning', reportId);
    await as(client);
    expect((await thread(null)).messages.map(m => [m.body, m.kind, m.from_staff, m.report_code])).toEqual([['Thanks for reporting. We are looking into it.', 'warning', true, 'RPT-0001']]);
    await as(worker);
    expect((await thread(null)).messages.map(m => m.body)).toEqual(['You were reported for spam. Please stop.']);
    const log = await db.query<{ target_id: string }>("SELECT target_id FROM public.admin_activity_log WHERE action_type='member_warning' ORDER BY target_id");
    expect(log.rows.map(r => r.target_id)).toEqual([client, worker]);
  });

  it('never lets a client or worker message, or read, another client or worker', async () => {
    await as(client);
    await expect(send(worker, 'Hi, contact me directly')).rejects.toThrow('only message the FrustFreeOps team');
    await expect(db.query('SELECT public.direct_thread($1)', [worker])).rejects.toThrow('your own conversation');
    await expect(db.query('SELECT public.mark_direct_messages_read($1)', [worker])).rejects.toThrow('your own conversation');
    await expect(db.query('SELECT public.admin_direct_threads()')).rejects.toThrow('Admins only');
    await as(worker);
    expect((await thread(null)).messages).toHaveLength(1);
  });

  it('lets a member reply to the team only, and tracks what each side has not read yet', async () => {
    await as(client);
    expect(await unread()).toBe(1);
    await db.query('SELECT public.mark_direct_messages_read(NULL)');
    expect(await unread()).toBe(0);
    await send(null, 'Understood, thank you.');
    await as(support);
    expect(await unread()).toBe(1);
    const t = await thread(client);
    expect(t.messages.map(m => m.from_staff)).toEqual([true, false]);
    await db.query('SELECT public.mark_direct_messages_read($1)', [client]);
    expect(await unread()).toBe(0);
    await as(worker);
    expect(await unread()).toBe(1);
  });

  it('refuses a report the member is not part of, empty messages and unknown members', async () => {
    await as(support);
    await expect(send(outsider, 'About that report', 'warning', reportId)).rejects.toThrow('not part of that report');
    await expect(send(client, '   ')).rejects.toThrow('up to 2000 characters');
    await expect(send('00000000-0000-4000-8000-0000000000ff', 'Hello')).rejects.toThrow('Member not found');
  });
});
