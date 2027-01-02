import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import type { Data, Entry } from './model';
import { it, expect, beforeAll, afterAll } from 'vitest';
const db = new PGlite();
const uid = '11111111-1111-4111-8111-111111111111';
const as = (role: string) => db.exec("set role authenticated;set test.role='" + role + "'");
type Results = { read: Data; save: string; leads: { rows: Entry[]; total: number };
  lead_history: Data['history']; activity: Data['history']; file: string; digest: boolean;
  cases: [string, string][]; export: boolean };
const call = async <T extends keyof Results>(op: T, k = '', doc = {}, id: string = null, file: string = null) =>
  (
    await db.query<{ r: Results[T] }>('select public.admin_growth_ops($1,$2,$3,$4,$5) r', [
      op,
      k,
      JSON.stringify(doc),
      id,
      file,
    ])
  ).rows[0].r;
beforeAll(async () => {
  await db.exec(`create role authenticated;create role anon;create role service_role;
 create schema auth;create function auth.uid() returns uuid language sql as $$ select '${uid}'::uuid $$;
 create function public.current_team_role() returns text language sql as $$ select current_setting('test.role') $$;
 create function public.is_super_admin() returns boolean language sql as $$ select public.current_team_role()='super_admin' $$;
 create table auth.users(id uuid,email text,email_confirmed_at timestamptz,created_at timestamptz);
 create table employees(status text,user_id uuid,full_name text,revoked_at timestamptz);
 create table profiles(user_id uuid,name text,email text,main_role text,created_at timestamptz,last_seen_at timestamptz,identity_verification_status text,bio text);
 create table user_team_roles(user_id uuid);
 create table tasks(id uuid,client_id uuid,created_at timestamptz,status text,cancelled_at timestamptz,financial_environment text);
 create table task_events(task_id uuid,task_state jsonb,created_at timestamptz);
 create table fixed_applications(selected_at timestamptz,worker_id uuid,task_id uuid);
 create table quote_offers(task_id uuid,quote_request_id uuid,created_at timestamptz,worker_id uuid);
 create table task_assignments(task_id uuid,locked_at timestamptz,worker_id uuid);
 create table quote_requests(id uuid,client_id uuid,status text);
 create table support_tickets(ticket_code text,user_id uuid,category text,status text);
 create table login_activity(user_id uuid,signed_in_at timestamptz);
 create table task_refunds(financial_environment text,completed_at timestamptz);
 insert into task_refunds values('live',now()),('quarantine',now());
 insert into auth.users values('${uid}','a@test.invalid',now(),now());
 `);
  await db.exec(
    readFileSync('drizzle/migrations/0194_team_view_only_browse.sql', 'utf8').split('-- A team-only')[0],
  );
  await db.exec(readFileSync('drizzle/migrations/0205_growth.sql', 'utf8'));
}, 30000);
afterAll(() => db.close());
it('denies raw tables and non-directory roles', async () => {
  await db.exec('set role anon');
  await expect(call('read')).rejects.toThrow();
  for (const role of ['client', 'worker', 'finance', 'support', 'moderator', 'verifier']) {
    await as(role);
    await expect(call('read')).rejects.toThrow('Forbidden');
    await expect(db.query('select * from growth.entry')).rejects.toThrow();
  }
});
it('links only pre-signup visits and excludes historical refunds', async () => {
  await db.exec(`set role anon;select growth_visit('${uid}','{"source":"muse"}');reset role;
 insert into profiles(user_id,created_at) values('${uid}',now());`);
  await as('super_admin');
  await db.exec(`select growth_visit('${uid}','{}')`);
  const d = await call('read');
  expect(d.people[0].visitor).toBe(uid);
  expect(d.refunds).toHaveLength(1);
  expect(d.traffic).toHaveLength(1);
  await expect(db.exec(`select growth_visit('${uid}','{"url":"secret"}')`)).rejects.toThrow();
});
it('creates, updates and archives with normalized unique email and history', async () => {
  await as('admin');
  const data = { Email: 'Lead@test.invalid', Name: 'Example', Stage: 'New' };
  const id = await call('save', 'lead', data);
  await expect(call('save', 'lead', { ...data, Email: 'lead@test.invalid' })).rejects.toThrow();
  await call('save', 'lead', { ...data, Stage: 'Qualified' }, id);
  await call('save', 'lead', { ...data, Stage: 'Archived' }, id);
  expect(await call('lead_history', '', {}, id)).toHaveLength(3);
  expect((await call('leads', '', { stage: 'Archived' })).rows[0].id).toBe(id);
  expect((await call('read')).entries).toHaveLength(0);
});
it('persists private decisions, validates files and denies employee reads, writes and exports', async () => {
  await as('super_admin');
  const decision = { Month: '2025-01', Description: 'Review', Priority: 'High', Status: 'Not started' };
  const id = await call('save', 'decision', decision);
  await call('save', 'decision', { ...decision, Status: 'Completed' }, id);
  const data = {
    Month: '2025-01',
    Platform: 'X',
    Campaign: 'winter',
    Content: 'One',
    File: 'a.pdf',
    Views: '4',
  };
  await expect(call('save', 'muse', data, null, 'YQ==')).rejects.toThrow('File type');
  const file = await call('save', 'muse', data, null, 'JVBERi0=');
  expect(await call('file', '', {}, file)).toBe('JVBERi0=');
  expect((await call('read')).entries.find((e) => e.id === id).data.Status).toBe('Completed');
  await as('admin');
  const d = await call('read');
  expect(d.billing).toBeUndefined();
  expect(d.entries.every((e) => e.kind === 'lead')).toBe(true);
  await expect(call('file', '', {}, file)).rejects.toThrow();
  await expect(call('export', 'report')).rejects.toThrow();
  await expect(call('save', 'decision', decision)).rejects.toThrow();
});
it('rejects self referral and deduplicates digest history', async () => {
  await as('super_admin');
  await expect(
    call('save', 'referral', {
      Code: 'abc',
      Referrer: uid,
      Referred: uid,
      Review: 'Verified',
      Evidence: 'test',
    }),
  ).rejects.toThrow('Distinct');
  for (let i = 0; i < 2; i++) await call('digest', 'founder', { Summary: 'Due 2' });
  expect((await call('read')).history.filter((h) => h.action === 'digest-founder')).toHaveLength(1);
});

it('rejects malformed anonymous events and bounds new writes when the quota is exhausted', async () => {
  await db.exec('reset role;set role anon');
  for (const input of [
    null,
    { source: 42 },
    { content: null },
    { term: 'a'.repeat(41) },
    { campaign: 'a b' },
    { source: ['x'] },
  ])
    await expect(
      db.query('select public.growth_visit($1,$2)', [uid, JSON.stringify(input)]),
    ).rejects.toThrow();
  await db.exec(
    "reset role; insert into growth.ingress select 'minute:'||i,date_trunc('minute',now()),38 from generate_series(0,15) i on conflict(bucket) do update set requests=38,period=excluded.period; set role anon;select growth_visit('22222222-2222-4222-8222-222222222222','{}');reset role",
  );
  expect(
    (await db.query("select * from growth.visit where visitor='22222222-2222-4222-8222-222222222222'")).rows,
  ).toHaveLength(0);
});

it('restricts exports and minimizes account data and shared labels', async () => {
  await as('admin');
  await expect(call('export', 'lead')).rejects.toThrow('Forbidden');
  expect((await call('read')).people).toEqual([]);
  await as('super_admin');
  const person = (await call('read')).people[0];
  for (const key of ['email','name','seen','verification']) expect(person).not.toHaveProperty(key);
  await as('super_admin');
  expect(await call('export', 'lead')).toBe(true);
  await expect(call('save','follow',{ Case:'Inactive Pro', Status:'Not started', Due:'2025-02-01' }))
    .rejects.toThrow('Private classification');
});

it('pages operational cases without names and isolates founder history', async () => {
  await db.exec("reset role; update profiles set main_role='worker', email='hidden@example.invalid'");
  await as('super_admin');
  const id = (await call('read')).entries.find(e => e.kind === 'decision').id;
  expect(await call('activity','',{},id)).toHaveLength(2);
  await as('admin');
  expect(await call('activity','',{},id)).toEqual([]);
  expect(await call('cases')).toEqual([['Missing bio',uid],['Verification incomplete',uid]]);
  expect(await call('cases','',{offset:'2'})).toEqual([]);
  await expect(call('cases','',{offset:'-1'})).rejects.toThrow();
});

it('denies every private table and verifies rollback and restored evidence', async () => {
  for (const role of ['anon', 'authenticated']) {
    await db.exec('reset role;set role ' + role);
    for (const table of ['visit','link','entry','history','files','billing','coverage','ingress'])
      await expect(db.query('select * from growth.' + table)).rejects.toThrow('permission denied');
  }
  await db.exec('reset role');
  const before = await db.query('select * from growth.coverage');
  await db.exec("begin;insert into growth.coverage values(true,now())");
  await expect(db.exec("insert into growth.coverage values(true,now())")).rejects.toThrow();
  await db.exec('rollback');
  expect((await db.query('select * from growth.coverage')).rows).toEqual(before.rows);
  const restored = new PGlite({ loadDataDir: await db.dumpDataDir() });
  try {
    for (const query of [
      "select item,encode(body,'hex') bytes from growth.files order by item",
      'select * from growth.entry order by id',
      'select * from growth.history order by at,ctid',
    ]) {
      const rows = (await db.query(query)).rows;
      expect(rows.length).toBeGreaterThan(0);
      expect((await restored.query(query)).rows).toEqual(rows);
    }
    await restored.exec('set role anon');
    await expect(restored.query('select * from growth.files')).rejects.toThrow('permission denied');
  } finally {
    await restored.close();
  }
}, 30000);
