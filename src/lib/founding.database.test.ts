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
/** Serials handed out so far: the figure every allocation rule uses (a removed membership keeps its number). */
const used = (role: string) => one<number>(`SELECT last_assigned_number AS v FROM founding_membership_counters WHERE role='${role}'`);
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
    CREATE TABLE profiles(user_id uuid PRIMARY KEY, name text, email text, country text, terms_accepted_at timestamptz, banned_at timestamptz, access_revoked boolean DEFAULT false, plan text DEFAULT 'free', active_role public.app_role, created_at timestamptz DEFAULT now());
    CREATE TABLE push_config(id boolean PRIMARY KEY DEFAULT true, dispatch_token text, function_url text, email_function_url text);
    CREATE TABLE sent_welcome(id uuid, at timestamptz DEFAULT now());
    CREATE SCHEMA net;
    CREATE FUNCTION net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds integer) RETURNS bigint LANGUAGE sql AS $$INSERT INTO public.sent_welcome(id) VALUES ((body->>'id')::uuid); SELECT 1::bigint$$;
    INSERT INTO push_config VALUES (true, 'token', 'https://push.test', 'https://email.test');
    CREATE TABLE user_roles(user_id uuid, role public.app_role, created_at timestamptz DEFAULT now());
    CREATE TABLE user_team_roles(user_id uuid PRIMARY KEY, team_role text);
    CREATE TABLE tasks(id uuid PRIMARY KEY, client_id uuid, locked_by uuid, status text, paid_at timestamptz);
    CREATE TABLE admin_activity_log(id serial PRIMARY KEY, admin_id uuid NOT NULL, action_type text NOT NULL, target_type text NOT NULL, target_id uuid, details jsonb NOT NULL DEFAULT '{}', created_at timestamptz DEFAULT now());
    CREATE FUNCTION public.active_role(_user_id uuid) RETURNS public.app_role LANGUAGE sql STABLE AS $$SELECT coalesce(p.active_role, (SELECT r.role FROM public.user_roles r WHERE r.user_id = _user_id ORDER BY r.created_at, r.role LIMIT 1)) FROM public.profiles p WHERE p.user_id = _user_id$$;
    CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT EXISTS(SELECT 1 FROM public.user_team_roles WHERE user_id=(SELECT id FROM public.whoami) AND team_role='super_admin')$$;
    INSERT INTO auth.users VALUES ('${admin}', now());
    INSERT INTO profiles(user_id, name, email, country, terms_accepted_at) VALUES ('${admin}', 'Owner', 'owner@private.test', 'IN', now());
    INSERT INTO user_roles(user_id, role) VALUES ('${admin}', 'client'), ('${admin}', 'worker');
    INSERT INTO user_team_roles VALUES ('${admin}', 'super_admin');
  `);
  for (const file of ['founding_members', 'founding_members_privileges', 'founding_programme']) await db.exec(readFileSync(new URL(`../../.lovable/sql/${file}.sql`, import.meta.url), 'utf8'));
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
  const c0 = await used('client'), w0 = await used('worker');
  await caps(c0 + 2, w0 + 1);
  const made: string[] = [];
  for (let i = 0; i < 6; i++) made.push(await account('client'));
  expect(await used('client')).toBe(c0 + 2);
  // The places went to the first two who qualified; the rest hold no membership at all.
  expect(await one<number>(`SELECT count(*)::int AS v FROM founding_members WHERE user_id IN ('${made[0]}', '${made[1]}') AND status = 'active'`)).toBe(2);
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
  expect(await used('worker')).toBe(w0 + 1);
  s = await stats();
  expect(s.campaign.active).toBe(false);
  expect(await one<boolean>('SELECT completed_at IS NOT NULL AS v FROM founding_settings')).toBe(true);
  await expect(caps(1, 1)).rejects.toThrow(/cannot be lower/);
  await as(null);
});

it('recognises existing eligible members in the order they qualified when the campaign reopens', async () => {
  const late = await account('client', true, `now() - interval '2 days'`), early = await account('client', true, `now() - interval '9 days'`);
  expect(await one<number>(`SELECT count(*)::int AS v FROM founding_members WHERE user_id IN ('${late}', '${early}')`)).toBe(0);
  const c = await used('client'), w = await used('worker');
  await caps(c + 1, w); // one more client place; reopening runs the backlog
  expect(await one<number>(`SELECT count(*)::int AS v FROM founding_members WHERE user_id='${early}' AND revoked_at IS NULL`)).toBe(1);
  expect(await one<number>(`SELECT count(*)::int AS v FROM founding_members WHERE user_id='${late}'`)).toBe(0);
  expect((await stats()).campaign.active).toBe(false); // full again, so it closed itself
  // Switched off: nothing is awarded and the homepage shows the community wording.
  await caps(c + 50, w + 50, false);
  await account('client');
  expect(await used('client')).toBe(c + 1);
  expect((await stats()).campaign.active).toBe(false);
});

// ---- Founding 1,000 programme: permanent numbers, statuses, history, welcome email and early access ----
const member = (id: string) => db.query<{ code: string; seat: number; status: string; role: string; welcome_requests: number }>(`SELECT membership_code AS code, seat, status, role::text AS role, welcome_requests FROM founding_members WHERE user_id='${id}'`).then(r => r.rows[0]);
const history = (id: string) => db.query<{ action: string }>(`SELECT action FROM founding_membership_audit WHERE user_id='${id}' ORDER BY id`).then(r => r.rows.map(x => x.action));

it('numbers memberships FFO-C-0001 / FFO-F-0001 in order, per role, and returns the same result on repeated requests', async () => {
  await caps(500, 500); // the real programme allocation; anyone left waiting by the tests above is numbered first
  const c0 = await used('client'), w0 = await used('worker');
  const a = await account('client'), b = await account('worker'), c = await account('client');
  const pad = (n: number) => String(n).padStart(4, '0');
  expect(await member(a)).toMatchObject({ code: `FFO-C-${pad(c0 + 1)}`, status: 'active', role: 'client' });
  expect(await member(b)).toMatchObject({ code: `FFO-F-${pad(w0 + 1)}`, role: 'worker' });
  expect(await member(c)).toMatchObject({ code: `FFO-C-${pad(c0 + 2)}` });
  await as(a);
  const first = await one<Record<string, unknown>>('SELECT founding_status() AS v'), again = await one<Record<string, unknown>>('SELECT award_founding_membership_if_eligible() AS v');
  await as(null);
  expect(first).toMatchObject({ member: true, status: 'active', code: `FFO-C-${pad(c0 + 1)}`, celebrated: false, features: [] });
  expect(again).toEqual(first);
  expect(await used('client')).toBe(c0 + 2);
  expect(await history(a)).toEqual(['awarded']);
  expect(await one<number>('SELECT count(*)::int - count(DISTINCT membership_code)::int AS v FROM founding_members')).toBe(0);
});

it('never lets a number be chosen, changed, deleted or reused', async () => {
  const a = await account('client');
  const before = await member(a);
  await expect(db.exec(`UPDATE founding_members SET seat = 1 WHERE user_id='${a}'`)).rejects.toThrow(/never be changed/);
  await expect(db.exec(`UPDATE founding_members SET role = 'worker' WHERE user_id='${a}'`)).rejects.toThrow(/never be changed/);
  await expect(db.exec(`UPDATE founding_members SET membership_code = 'FFO-C-0001' WHERE user_id='${a}'`)).rejects.toThrow();
  await expect(db.exec(`DELETE FROM founding_members WHERE user_id='${a}'`)).rejects.toThrow(/cannot be deleted/);
  await expect(db.exec(`UPDATE founding_membership_counters SET last_assigned_number = 0`)).rejects.toThrow(/never released/);
  await expect(db.exec(`UPDATE founding_membership_audit SET reason = 'x'`)).rejects.toThrow(/append-only/);
  await expect(db.exec(`INSERT INTO founding_members(user_id, role, seat, qualified_at) VALUES ('${u(78)}', 'client', 501, now())`)).rejects.toThrow();
  // A removed membership and a deleted account both keep their serial consumed: the next member gets the next number.
  await as(admin); await db.exec(`SELECT admin_set_founding_membership('${a}', 'revoke', 'Fraudulent registration')`); await as(null);
  await db.exec(`DELETE FROM user_roles WHERE user_id='${a}'; DELETE FROM profiles WHERE user_id='${a}'; DELETE FROM auth.users WHERE id='${a}'`);
  expect(await member(a)).toMatchObject({ code: before.code, status: 'revoked' });
  const next = await account('client');
  expect((await member(next)).seat).toBe(before.seat + 1);
  await as(admin);
  const page = await one<{ memberships: { code: string; account_deleted: boolean }[] }>(`SELECT admin_founding_memberships('client', 'revoked', '${before.code}') AS v`);
  await as(null);
  expect(page.memberships).toEqual([expect.objectContaining({ code: before.code, account_deleted: true })]);
});

it('rolls a failed award back completely and records the failure without blocking the profile save', async () => {
  await db.exec(`CREATE FUNCTION fail_award() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'simulated failure'; END$$;
    CREATE TRIGGER fail_award BEFORE INSERT ON founding_members FOR EACH ROW EXECUTE FUNCTION fail_award();`);
  const n = await used('worker');
  const w = await account('worker');
  await db.exec('DROP TRIGGER fail_award ON founding_members');
  expect(await one<boolean>(`SELECT terms_accepted_at IS NOT NULL AS v FROM profiles WHERE user_id='${w}'`)).toBe(true); // registration itself succeeded
  expect(await member(w)).toBeUndefined();
  expect(await used('worker')).toBe(n); // the counter did not move
  expect(await history(w)).toEqual(['award_failed']);
  // The member's next visit retries safely.
  await as(w);
  expect(await one<Record<string, unknown>>('SELECT founding_status() AS v')).toMatchObject({ member: true });
  await as(null);
  expect(await used('worker')).toBe(n + 1);
});

it('refuses a second award to the same mailbox written another way and shows it to staff', async () => {
  const a = await account('client');
  await db.exec(`UPDATE profiles SET email = 'jane.doe@gmail.com' WHERE user_id='${a}'`);
  const twin = u(next++);
  await db.exec(`INSERT INTO auth.users VALUES ('${twin}', now());
    INSERT INTO profiles(user_id, name, email, country) VALUES ('${twin}', 'Jane Again', 'JaneDoe+second@googlemail.com', 'IN');
    INSERT INTO user_roles(user_id, role) VALUES ('${twin}', 'client');
    UPDATE profiles SET terms_accepted_at = now() WHERE user_id='${twin}';`);
  expect(await member(twin)).toBeUndefined();
  await as(admin);
  const preview = await one<{ excluded: { email: string; why: string }[] }>('SELECT admin_founding_backfill_preview() AS v');
  const overview = await one<{ accounts: { user_id: string; same_identity: { email: string }[] }[] }>(`SELECT admin_founding_overview('Jane Again') AS v`);
  await as(null);
  expect(preview.excluded.find(e => e.email.startsWith('JaneDoe'))?.why).toBe('Possible duplicate of an existing member');
  expect(overview.accounts[0].same_identity).toEqual([expect.objectContaining({ email: 'jane.doe@gmail.com' })]);
});

it('suspends, reinstates and revokes with a recorded reason, keeping the same number throughout', async () => {
  const w = await account('worker'), code = (await member(w)).code;
  await as(w);
  await expect(db.exec(`SELECT admin_set_founding_membership('${w}', 'reinstate', 'me')`)).rejects.toThrow(/Only super-admins/);
  await as(admin);
  await expect(db.exec(`SELECT admin_set_founding_membership('${w}', 'suspend', ' ')`)).rejects.toThrow(/reason is required/);
  await db.exec(`SELECT admin_set_founding_membership('${w}', 'suspend', 'Under review')`);
  await as(w);
  expect(await one<Record<string, unknown>>('SELECT founding_status() AS v')).toMatchObject({ member: false, status: 'suspended', code, features: [] });
  await db.exec('SET ROLE authenticated');
  try { expect((await db.query(`SELECT user_id FROM founding_members WHERE user_id='${w}'`)).rows).toEqual([]); } finally { await db.exec('RESET ROLE'); } // no badge while suspended
  await as(admin);
  await db.exec(`SELECT admin_set_founding_membership('${w}', 'reinstate', 'Review passed')`);
  expect(await member(w)).toMatchObject({ code, status: 'active' });
  await db.exec(`SELECT admin_set_founding_membership('${w}', 'revoke', 'Fraudulent account')`);
  await as(w);
  expect(await one<Record<string, unknown>>('SELECT founding_status() AS v')).toMatchObject({ member: false, status: 'revoked', code: null });
  await as(admin);
  const audit = await one<{ action: string; reason: string; by: string }[]>(`SELECT admin_founding_audit('${w}') AS v`);
  await as(null);
  expect(audit.map(x => x.action)).toEqual(['revoked', 'reinstated', 'suspended', 'awarded']);
  expect(audit[0]).toMatchObject({ reason: 'Fraudulent account', by: 'Owner' });
  expect((await member(w)).code).toBe(code);
});

it('holds a membership while the account is banned and gives it back with the same number', async () => {
  const c = await account('client'), code = (await member(c)).code;
  await db.exec(`UPDATE profiles SET banned_at = now() WHERE user_id='${c}'`);
  expect(await member(c)).toMatchObject({ status: 'suspended', code });
  await db.exec(`UPDATE profiles SET banned_at = NULL WHERE user_id='${c}'`);
  expect(await member(c)).toMatchObject({ status: 'active', code });
  // A staff suspension is not lifted by an unrelated account change.
  await as(admin); await db.exec(`SELECT admin_set_founding_membership('${c}', 'suspend', 'Manual hold')`); await as(null);
  await db.exec(`UPDATE profiles SET access_revoked = true WHERE user_id='${c}'; UPDATE profiles SET access_revoked = false WHERE user_id='${c}'`);
  expect((await member(c)).status).toBe('suspended');
});

it('keeps one membership, number and award role through a role change, a name change and a Pro upgrade or cancellation', async () => {
  const c = await account('client'), before = await member(c);
  await db.exec(`INSERT INTO user_roles(user_id, role, created_at) VALUES ('${c}', 'worker', now() + interval '1 day');
    UPDATE profiles SET active_role = 'worker', name = 'New Display Name', plan = 'pro' WHERE user_id='${c}'; UPDATE profiles SET plan = 'free' WHERE user_id='${c}'`);
  await as(c);
  const s = await one<Record<string, unknown>>('SELECT founding_status() AS v');
  await as(null);
  expect(s).toMatchObject({ member: true, role: 'client', code: before.code, name: 'New Display Name' });
  expect(await one<number>(`SELECT count(*)::int AS v FROM founding_members WHERE user_id='${c}'`)).toBe(1);
  expect(await one<string>(`SELECT plan AS v FROM profiles WHERE user_id='${c}'`)).toBe('free'); // membership never touches the plan
});

it('asks for the welcome email once per award, again only on a staff resend, and marks the celebration once', async () => {
  const c = await account('client');
  const id = await one<string>(`SELECT id::text AS v FROM founding_members WHERE user_id='${c}'`);
  const sent = () => one<number>(`SELECT count(*)::int AS v FROM sent_welcome WHERE id='${id}'`);
  expect(await sent()).toBe(1);
  await db.exec(`UPDATE profiles SET name = 'Changed' WHERE user_id='${c}'`); // a duplicate eligibility event
  await as(c);
  await db.query('SELECT founding_status()');
  expect(await sent()).toBe(1);
  await db.exec(`SELECT mark_founding_seen('celebrated'); SELECT mark_founding_seen('read')`);
  const first = await one<string>(`SELECT celebrated_at::text AS v FROM founding_members WHERE user_id='${c}'`);
  await db.exec(`SELECT mark_founding_seen('celebrated')`);
  expect(await one<string>(`SELECT celebrated_at::text AS v FROM founding_members WHERE user_id='${c}'`)).toBe(first);
  expect(await one<Record<string, unknown>>('SELECT founding_status() AS v')).toMatchObject({ celebrated: true, notice_read: true, notice_cleared: false });
  await expect(db.exec(`SELECT admin_resend_founding_welcome('${c}')`)).rejects.toThrow(/Only super-admins/);
  await as(admin); await db.exec(`SELECT admin_resend_founding_welcome('${c}')`); await as(null);
  expect(await sent()).toBe(2);
  expect((await member(c)).welcome_requests).toBe(2);
  // A delivery problem never undoes an award.
  await db.exec(`CREATE OR REPLACE FUNCTION net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds integer) RETURNS bigint LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'mail service down'; END$$`);
  const d = await account('client');
  expect((await member(d)).status).toBe('active');
});

it('opens a feature early to active founding members only, never past the plan, the role, the dates or a switch-off', async () => {
  const fm = await account('client'), other = u(next++);
  await db.exec(`INSERT INTO auth.users VALUES ('${other}', now()); INSERT INTO profiles(user_id, name, email, country) VALUES ('${other}', 'Not a member', 'plain@private.test', 'IN'); INSERT INTO user_roles(user_id, role) VALUES ('${other}', 'client');`);
  const can = async (who: string | null, key = 'advanced_connecting_filters') => { await as(who); const v = await one<boolean>(`SELECT has_feature_access('${key}') AS v`); await as(null); return v; };
  const save = async (args: string) => { await as(admin); await db.exec(`SELECT admin_save_feature_flag(${args})`); await as(null); };
  await as(fm);
  await expect(db.exec(`SELECT admin_save_feature_flag('x_feature', 'X', '', true, 'everyone', '{client}', false, NULL, NULL)`)).rejects.toThrow(/Only super-admins/);
  await as(null);
  await save(`'advanced_connecting_filters', 'Advanced Connecting filters', 'Filter the globe further.', true, 'founding', '{client,worker}', false, NULL, NULL`);
  expect(await can(fm)).toBe(true);
  expect(await can(other)).toBe(false);
  expect(await can(null)).toBe(false);
  expect(await can(fm, 'no_such_feature')).toBe(false);
  await as(fm);
  expect((await one<{ features: { key: string }[] }>('SELECT founding_status() AS v')).features).toEqual([expect.objectContaining({ key: 'advanced_connecting_filters', name: 'Advanced Connecting filters' })]);
  await as(null);
  // A Pro-only feature stays Pro-only; a role limit and the dates hold; switching off is immediate.
  await save(`'advanced_connecting_filters', 'Advanced Connecting filters', '', true, 'founding', '{client,worker}', true, NULL, NULL`);
  expect(await can(fm)).toBe(false);
  await db.exec(`UPDATE profiles SET plan = 'pro' WHERE user_id='${fm}'`);
  expect(await can(fm)).toBe(true);
  await save(`'advanced_connecting_filters', 'Advanced Connecting filters', '', true, 'founding', '{worker}', false, NULL, NULL`);
  expect(await can(fm)).toBe(false);
  await save(`'advanced_connecting_filters', 'Advanced Connecting filters', '', true, 'founding', '{client}', false, now() + interval '1 day', NULL`);
  expect(await can(fm)).toBe(false);
  await save(`'advanced_connecting_filters', 'Advanced Connecting filters', '', true, 'founding', '{client}', false, NULL, NULL`);
  expect(await can(fm)).toBe(true);
  // Early access is lost with the membership and with the switch, independently of each other.
  await as(admin); await db.exec(`SELECT admin_set_founding_membership('${fm}', 'suspend', 'Check')`); await as(null);
  expect(await can(fm)).toBe(false);
  await as(admin); await db.exec(`SELECT admin_set_founding_membership('${fm}', 'reinstate', 'Fine')`); await as(null);
  await save(`'advanced_connecting_filters', 'Advanced Connecting filters', '', false, 'founding', '{client}', false, NULL, NULL`);
  expect(await can(fm)).toBe(false);
  expect((await member(fm)).status).toBe('active');
  // Selected members and internal testing.
  await save(`'new_dashboard_experience', 'New dashboard', '', true, 'selected', '{client,worker}', false, NULL, NULL`);
  expect(await can(other, 'new_dashboard_experience')).toBe(false);
  await as(admin); await db.exec(`SELECT admin_set_feature_user('new_dashboard_experience', 'plain@private.test', true)`); await as(null);
  expect(await can(other, 'new_dashboard_experience')).toBe(true);
  await save(`'new_dashboard_experience', 'New dashboard', '', true, 'internal', '{client,worker}', false, NULL, NULL`);
  expect(await can(other, 'new_dashboard_experience')).toBe(false);
  expect(await can(admin, 'new_dashboard_experience')).toBe(true);
});

it('previews the backfill in qualification order, awards nothing while paused, and awards exactly the preview on confirmation', async () => {
  await as(admin); await db.exec(`SELECT admin_set_founding_campaign(false, 500, 500, false)`); await as(null);
  const second = await account('worker', true, `now() - interval '3 days'`), first = await account('worker', true, `now() - interval '8 days'`);
  const staffer = await account('worker', true, `now() - interval '9 days'`);
  await db.exec(`INSERT INTO user_team_roles VALUES ('${staffer}', 'support')`);
  expect(await member(first)).toBeUndefined();
  const w = await used('worker');
  await as(admin);
  const preview = await one<{ campaign_active: boolean; eligible: { user_id: string; proposed_code: string; place: boolean }[]; excluded: { why: string }[] }>('SELECT admin_founding_backfill_preview() AS v');
  const mine = preview.eligible.filter(e => [first, second].includes(e.user_id));
  expect(preview.campaign_active).toBe(false);
  expect(mine.map(e => e.user_id)).toEqual([first, second]); // older qualification first
  expect(preview.eligible.some(e => e.user_id === staffer)).toBe(false);
  expect(preview.excluded.some(e => e.why === 'Staff account')).toBe(true);
  await expect(db.exec('SELECT admin_run_founding_backfill()')).rejects.toThrow(/Resume the campaign/);
  expect(await used('worker')).toBe(w); // the preview consumed nothing
  await db.exec(`SELECT admin_set_founding_campaign(true, 500, 500, false)`); // resuming is the confirmation
  await as(null);
  for (const e of mine) expect((await member(e.user_id)).code).toBe(e.proposed_code);
  expect(await member(staffer)).toBeUndefined();
  await as(first);
  await expect(db.query('SELECT admin_founding_backfill_preview()')).rejects.toThrow(/Only super-admins/);
  await as(null);
});

it('hands out the last place of each role once, then completes; later registrations work but receive nothing', async () => {
  await as(admin); await db.exec('SELECT admin_run_founding_backfill()'); await as(null); // anyone still waiting from earlier tests
  const c = await used('client'), w = await used('worker');
  await caps(c + 1, w + 1);
  const lastClient = await account('client'), lateClient = await account('client');
  expect((await member(lastClient)).seat).toBe(c + 1);
  expect(await member(lateClient)).toBeUndefined();
  expect(await one<boolean>(`SELECT terms_accepted_at IS NOT NULL AS v FROM profiles WHERE user_id='${lateClient}'`)).toBe(true);
  expect((await stats()).campaign).toMatchObject({ active: true, client_awarded: c + 1, client_cap: c + 1 });
  const lastWorker = await account('worker'), lateWorker = await account('worker');
  expect((await member(lastWorker)).seat).toBe(w + 1);
  expect(await member(lateWorker)).toBeUndefined();
  expect((await stats()).campaign.active).toBe(false); // completed by itself
  // Removing a member after completion frees nothing: the allocation counts numbers, not badges.
  await as(admin);
  await db.exec(`SELECT admin_set_founding_membership('${lastClient}', 'revoke', 'Fraud')`);
  await db.exec(`SELECT admin_set_founding_campaign(true, ${c + 1}, ${w + 1}, false)`);
  await expect(db.exec(`SELECT admin_set_founding_campaign(true, 501, 500, false)`)).rejects.toThrow(/limited to 500/);
  await as(null);
  expect(await one<boolean>(`SELECT try_award_founding('${lateClient}') AS v`)).toBe(false);
  expect(await used('client')).toBe(c + 1);
  const s = await stats();
  expect(JSON.stringify(s)).not.toMatch(/FFO-|private\.test/);
});

it('keeps visitors and members out of the membership records and staff functions', async () => {
  const can = (role: string, fn: string) => one<boolean>(`SELECT has_function_privilege('${role}', 'public.${fn}', 'execute') AS v`);
  const table = (role: string, t: string) => one<boolean>(`SELECT has_table_privilege('${role}', 'public.${t}', 'select') AS v`);
  for (const fn of ['founding_status()', 'has_feature_access(text)', 'mark_founding_seen(text)', 'admin_founding_memberships(text, text, text, date, date, integer)', 'admin_set_founding_membership(uuid, text, text)', 'admin_run_founding_backfill()', 'admin_feature_flags()', 'feature_access_for(uuid, text)'])
    expect(await can('anon', fn)).toBe(false);
  for (const fn of ['try_award_founding(uuid)', 'award_founding_backlog()', 'founding_log(uuid, text, text, text, text, uuid)', 'founding_welcome_dispatch(uuid)', 'feature_access_for(uuid, text)', 'founding_backfill_plan()'])
    expect(await can('authenticated', fn)).toBe(false);
  for (const t of ['founding_membership_counters', 'founding_membership_audit', 'feature_flags']) { expect(await table('anon', t)).toBe(false); expect(await table('authenticated', t)).toBe(false); }
  await db.exec('SET ROLE authenticated');
  try {
    for (const column of ['membership_code', 'seat', 'status_reason', 'celebrated_at']) await expect(db.query(`SELECT ${column} FROM founding_members`)).rejects.toThrow(/permission denied/);
    await expect(db.exec(`UPDATE founding_members SET status = 'active'`)).rejects.toThrow(/permission denied/);
  } finally { await db.exec('RESET ROLE'); }
});
