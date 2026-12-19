import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';

let db: PGlite;
const u = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const admin = u(900);
const as = (id: string | null) => db.exec(`UPDATE whoami SET id = ${id ? `'${id}'` : 'NULL'}`);
const one = async <T,>(sql: string) => (await db.query<{ v: T }>(sql)).rows[0].v;
type Stats = { clients: number; freelancers: number; projects: number; campaign: { active: boolean; client_cap: number; worker_cap: number; client_awarded: number; worker_awarded: number } };
const stats = () => one<Stats>('SELECT community_stats() AS v');
const active = (role: string) => one<number>(`SELECT count(*)::int AS v FROM founding_members WHERE role='${role}' AND revoked_at IS NULL`);
let next = 100;
/** A registered account; `ready` also confirms the email and accepts the Terms, which is what qualifies it. */
async function account(role: 'client' | 'worker', ready = true, at = 'now()') {
  const id = u(next++);
  await db.exec(`INSERT INTO auth.users VALUES ('${id}', ${ready ? at : 'NULL'});
    INSERT INTO profiles(user_id, name, email, country, created_at) VALUES ('${id}', 'Member ${id.slice(-3)}', 'm${id.slice(-3)}@private.test', 'IN', ${at});
    INSERT INTO user_roles(user_id, role, created_at) VALUES ('${id}', '${role}', ${at});
    ${ready ? `UPDATE profiles SET terms_accepted_at = ${at} WHERE user_id='${id}';` : ''}`);
  return id;
}
const caps = (c: number, w: number, on = true, done = false) => db.exec(`UPDATE whoami SET id='${admin}'; SELECT admin_set_founding_campaign(${on}, ${c}, ${w}, ${done}); UPDATE whoami SET id=NULL;`);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE TABLE whoami(id uuid); INSERT INTO whoami VALUES (NULL); GRANT SELECT ON whoami TO authenticated, anon;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT id FROM public.whoami$$;
    GRANT USAGE ON SCHEMA auth TO authenticated, anon;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, email_confirmed_at timestamptz);
    CREATE TYPE public.app_role AS ENUM ('client','worker');
    CREATE TABLE profiles(user_id uuid PRIMARY KEY, name text, email text, country text, terms_accepted_at timestamptz, banned_at timestamptz, access_revoked boolean DEFAULT false, created_at timestamptz DEFAULT now());
    CREATE TABLE user_roles(user_id uuid, role public.app_role, created_at timestamptz DEFAULT now());
    CREATE TABLE user_team_roles(user_id uuid PRIMARY KEY, team_role text);
    CREATE TABLE tasks(id uuid PRIMARY KEY, client_id uuid, locked_by uuid, status text, paid_at timestamptz);
    CREATE TABLE admin_activity_log(id serial PRIMARY KEY, admin_id uuid NOT NULL, action_type text NOT NULL, target_type text NOT NULL, target_id uuid, details jsonb NOT NULL DEFAULT '{}', created_at timestamptz DEFAULT now());
    CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT EXISTS(SELECT 1 FROM public.user_team_roles WHERE user_id=(SELECT id FROM public.whoami) AND team_role='super_admin')$$;
    INSERT INTO auth.users VALUES ('${admin}', now());
    INSERT INTO profiles(user_id, name, email, country, terms_accepted_at) VALUES ('${admin}', 'Owner', 'owner@private.test', 'IN', now());
    INSERT INTO user_roles(user_id, role) VALUES ('${admin}', 'client'), ('${admin}', 'worker');
    INSERT INTO user_team_roles VALUES ('${admin}', 'super_admin');
  `);
  await db.exec(readFileSync(new URL('../../.lovable/sql/founding_members.sql', import.meta.url), 'utf8'));
});
afterAll(async () => { await db.close(); });

it('starts with the proposed 500 + 500 allocation and counts no staff account', async () => {
  expect(await stats()).toEqual({ clients: 0, freelancers: 0, projects: 0, campaign: { active: true, client_cap: 500, worker_cap: 500, client_awarded: 0, worker_awarded: 0 } });
});

it('counts only genuine, confirmed accounts and updates when someone registers or confirms', async () => {
  const c1 = await account('client'), w1 = await account('worker');
  const pending = await account('client', false);
  expect(await stats()).toMatchObject({ clients: 1, freelancers: 1 });
  await db.exec(`UPDATE auth.users SET email_confirmed_at = now() WHERE id='${pending}'`);
  expect((await stats()).clients).toBe(2);
  // Banned, suspended and test accounts drop out; an account holding both roles counts once in each.
  const banned = await account('worker'), suspended = await account('worker'), test = await account('worker'), both = await account('client');
  await db.exec(`UPDATE profiles SET banned_at = now() WHERE user_id='${banned}'; UPDATE profiles SET access_revoked = true WHERE user_id='${suspended}';
    INSERT INTO user_roles(user_id, role) VALUES ('${both}', 'worker'), ('${both}', 'worker');`);
  await as(admin); await db.exec(`SELECT admin_set_community_exclusion('${test}', true, 'Sandbox test account')`); await as(null);
  expect(await stats()).toMatchObject({ clients: 3, freelancers: 2 });
  expect([c1, w1].length).toBe(2);
});

it('counts a project only when it is approved, paid and between two genuine members', async () => {
  const c = await account('client'), w = await account('worker'), test = await account('worker');
  await as(admin); await db.exec(`SELECT admin_set_community_exclusion('${test}', true, 'Demo project account')`); await as(null);
  const before = (await stats()).projects;
  await db.exec(`INSERT INTO tasks VALUES
    ('${u(1)}','${c}','${w}','approved',now()),
    ('${u(2)}','${c}','${w}','locked',now()),
    ('${u(3)}','${c}','${w}','cancelled',now()),
    ('${u(4)}','${c}','${w}','resolved',now()),
    ('${u(5)}','${c}','${w}','approved',NULL),
    ('${u(6)}','${c}','${test}','approved',now()),
    ('${u(7)}','${admin}','${w}','approved',now()),
    ('${u(8)}','${c}','${c}','approved',now())`);
  expect((await stats()).projects).toBe(before + 1);
  await db.exec(`UPDATE tasks SET status='approved' WHERE id='${u(2)}'`);
  expect((await stats()).projects).toBe(before + 2);
});

it('gives a visitor numbers only', async () => {
  const s = await stats();
  expect(Object.keys(s).sort()).toEqual(['campaign', 'clients', 'freelancers', 'projects']);
  expect(JSON.stringify(s)).not.toMatch(/private\.test|Member|0000-0000/);
  const can = (role: string, fn: string) => one<boolean>(`SELECT has_function_privilege('${role}', 'public.${fn}', 'execute') AS v`);
  expect(await can('anon', 'community_stats()')).toBe(true);
  for (const fn of ['founding_status()', 'admin_founding_overview(text)', 'try_award_founding(uuid)', 'award_founding_backlog()', 'admin_review_founding_member(uuid, boolean, text)']) expect(await can('anon', fn)).toBe(false);
  for (const fn of ['try_award_founding(uuid)', 'award_founding_backlog()', 'founding_check(uuid)']) expect(await can('authenticated', fn)).toBe(false);
  expect(await one<boolean>(`SELECT has_table_privilege('anon', 'public.founding_members', 'select') OR has_table_privilege('anon', 'public.community_exclusions', 'select') OR has_table_privilege('authenticated', 'public.founding_settings', 'select') AS v`)).toBe(false);
});

it('awards one membership per person, for the role they registered with first, and never twice', async () => {
  const c = await account('client');
  expect(await one<string>(`SELECT role::text AS v FROM founding_members WHERE user_id='${c}'`)).toBe('client');
  await db.exec(`INSERT INTO user_roles(user_id, role, created_at) VALUES ('${c}', 'worker', now() + interval '1 day')`);
  expect(await one<boolean>(`SELECT try_award_founding('${c}') AS v`)).toBe(false);
  await db.exec(`UPDATE profiles SET name = 'Renamed' WHERE user_id='${c}'`);
  expect(await one<number>(`SELECT count(*)::int AS v FROM founding_members WHERE user_id='${c}'`)).toBe(1);
  await expect(db.exec(`INSERT INTO founding_members(user_id, role, seat, qualified_at) VALUES ('${c}', 'worker', 999, now())`)).rejects.toThrow();
  // Staff, unconfirmed and incomplete accounts never qualify.
  const unconfirmed = await account('worker', false);
  await db.exec(`UPDATE profiles SET terms_accepted_at = now() WHERE user_id='${unconfirmed}'`);
  expect(await one<number>(`SELECT count(*)::int AS v FROM founding_members WHERE user_id IN ('${unconfirmed}', '${admin}')`)).toBe(0);
  await as(unconfirmed);
  expect(await one<Record<string, unknown>>('SELECT founding_status() AS v')).toMatchObject({ member: false, eligible: false, missing: ['email'] });
  await as(c);
  expect(await one<Record<string, unknown>>('SELECT founding_status() AS v')).toMatchObject({ member: true, role: 'client', missing: [] });
  await as(null);
  await expect(db.query('SELECT founding_status()')).rejects.toThrow(/Sign in required/);
});

it('lets signed-in members see current badges but never the review notes', async () => {
  const w = await account('worker');
  await as(admin); await db.exec(`SELECT admin_review_founding_member('${w}', false, 'Duplicate of another account')`); await as(null);
  await db.exec('SET ROLE authenticated');
  try {
    const visible = (await db.query<{ user_id: string }>('SELECT user_id FROM founding_members')).rows.map(r => r.user_id);
    expect(visible.length).toBeGreaterThan(0);
    expect(visible).not.toContain(w);
    await expect(db.query('SELECT revoke_reason FROM founding_members')).rejects.toThrow(/permission denied/);
    await expect(db.query('SELECT * FROM community_exclusions')).rejects.toThrow(/permission denied/);
    await expect(db.exec(`INSERT INTO founding_members(user_id, role, seat, qualified_at) VALUES ('${u(77)}', 'client', 500, now())`)).rejects.toThrow(/permission denied/);
  } finally { await db.exec('RESET ROLE'); }
});

it('keeps a removed badge removed until staff restore it, and records every manual change', async () => {
  const w = await account('worker');
  await as(w);
  await expect(db.exec(`SELECT admin_review_founding_member('${w}', false, 'x')`)).rejects.toThrow(/Only super-admins/);
  await expect(db.query('SELECT admin_founding_overview()')).rejects.toThrow(/Only super-admins/);
  await expect(db.exec(`SELECT admin_set_founding_campaign(true, 1, 1, false)`)).rejects.toThrow(/Only super-admins/);
  await as(admin);
  await expect(db.exec(`SELECT admin_review_founding_member('${w}', false, '  ')`)).rejects.toThrow(/reason is required/);
  await db.exec(`SELECT admin_review_founding_member('${w}', false, 'Fraudulent registration')`);
  await as(null);
  expect(await one<boolean>(`SELECT try_award_founding('${w}') AS v`)).toBe(false);
  await db.exec(`UPDATE profiles SET name = 'Again' WHERE user_id='${w}'`);
  expect(await one<boolean>(`SELECT revoked_at IS NOT NULL AS v FROM founding_members WHERE user_id='${w}'`)).toBe(true);
  await as(admin);
  await db.exec(`SELECT admin_review_founding_member('${w}', true, 'Reviewed: genuine member')`);
  expect(await one<boolean>(`SELECT revoked_at IS NULL AS v FROM founding_members WHERE user_id='${w}'`)).toBe(true);
  // Marking an account as a test account removes its badge; counting it again does not hand the badge back.
  await db.exec(`SELECT admin_set_community_exclusion('${w}', true, 'Internal test')`);
  await db.exec(`SELECT admin_set_community_exclusion('${w}', false, 'Marked by mistake')`);
  expect(await one<boolean>(`SELECT revoked_at IS NOT NULL AS v FROM founding_members WHERE user_id='${w}'`)).toBe(true);
  const overview = await one<{ accounts: { user_id: string; member: { revoke_reason: string } | null }[] }>('SELECT admin_founding_overview() AS v');
  expect(overview.accounts.find(a => a.user_id === w)?.member?.revoke_reason).toContain('Internal test');
  await as(null);
  const log = (await db.query<{ action_type: string }>(`SELECT action_type FROM admin_activity_log WHERE target_id='${w}' ORDER BY id`)).rows.map(r => r.action_type);
  expect(log).toEqual(['founding_member_removed', 'founding_member_restored', 'community_exclusion_change', 'community_exclusion_change']);
});

it('never exceeds a role allocation, tells which category is left, then completes by itself', async () => {
  const c0 = await active('client'), w0 = await active('worker');
  await caps(c0 + 2, w0 + 1);
  const made: string[] = [];
  for (let i = 0; i < 6; i++) made.push(await account('client'));
  expect(await active('client')).toBe(c0 + 2);
  // The places went to the first two who qualified; the rest hold no membership at all.
  expect(await one<number>(`SELECT count(*)::int AS v FROM founding_members WHERE user_id IN ('${made[0]}', '${made[1]}') AND revoked_at IS NULL`)).toBe(2);
  expect(await one<number>(`SELECT count(*)::int AS v FROM founding_members WHERE user_id IN (${made.slice(2).map(m => `'${m}'`).join(',')})`)).toBe(0);
  let s = await stats();
  expect(s.campaign).toMatchObject({ active: true, client_awarded: s.campaign.client_cap, worker_awarded: s.campaign.worker_cap - 1 });
  await as(made[5]);
  expect(await one<Record<string, unknown>>('SELECT founding_status() AS v')).toMatchObject({ member: false, eligible: true, role_full: true, active: true });
  await as(null);
  // A full client allocation never spills into the freelancer one.
  await db.exec(`INSERT INTO user_roles(user_id, role, created_at) VALUES ('${made[5]}', 'worker', now() + interval '1 day')`);
  expect(await one<boolean>(`SELECT try_award_founding('${made[5]}') AS v`)).toBe(false);
  await account('worker'); await account('worker');
  expect(await active('worker')).toBe(w0 + 1);
  s = await stats();
  expect(s.campaign.active).toBe(false);
  expect(await one<boolean>('SELECT completed_at IS NOT NULL AS v FROM founding_settings')).toBe(true);
  await expect(caps(1, 1)).rejects.toThrow(/cannot be lower/);
  await as(null);
});

it('recognises existing eligible members in the order they qualified when the campaign reopens', async () => {
  const late = await account('client', true, `now() - interval '2 days'`), early = await account('client', true, `now() - interval '9 days'`);
  expect(await one<number>(`SELECT count(*)::int AS v FROM founding_members WHERE user_id IN ('${late}', '${early}')`)).toBe(0);
  const c = await active('client'), w = await active('worker');
  await caps(c + 1, w); // one more client place; reopening runs the backlog
  expect(await one<number>(`SELECT count(*)::int AS v FROM founding_members WHERE user_id='${early}' AND revoked_at IS NULL`)).toBe(1);
  expect(await one<number>(`SELECT count(*)::int AS v FROM founding_members WHERE user_id='${late}'`)).toBe(0);
  expect((await stats()).campaign.active).toBe(false); // full again, so it closed itself
  // Switched off: nothing is awarded and the homepage shows the community wording.
  await caps(c + 50, w + 50, false);
  await account('client');
  expect(await active('client')).toBe(c + 1);
  expect((await stats()).campaign.active).toBe(false);
});
