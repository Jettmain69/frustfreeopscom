import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { PublicExplore } from './public';

let db: PGlite;
const u = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const client = u(1), worker = u(2), banned = u(3);
const as = (id: string | null) => db.exec(`UPDATE whoami SET id = ${id ? `'${id}'` : 'NULL'}`);
const explore = async () => (await db.query<{ v: PublicExplore }>('SELECT public_explore() AS v')).rows[0].v;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE TABLE whoami(id uuid); INSERT INTO whoami VALUES (NULL);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT id FROM public.whoami$$;
    CREATE TABLE auth.users(id uuid, email_confirmed_at timestamptz);
    CREATE TYPE public.app_role AS ENUM ('client','worker');
    CREATE TABLE platform_config(key text PRIMARY KEY, enabled boolean, updated_at timestamptz, updated_by uuid);
    ALTER TABLE platform_config ENABLE ROW LEVEL SECURITY;
    INSERT INTO platform_config(key, enabled) VALUES ('public_connecting_enabled', true);
    CREATE FUNCTION public.feature_enabled(_key text) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT coalesce((SELECT enabled FROM public.platform_config WHERE key=_key), false)$$;
    CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
    CREATE FUNCTION public.task_post_expires_at(text,boolean,timestamptz,timestamptz) RETURNS timestamptz LANGUAGE sql AS $$SELECT null::timestamptz$$;
    CREATE TABLE profiles(user_id uuid, name text, email text, phone text, country text, state text, city text, access_revoked boolean DEFAULT false, banned_at timestamptz, created_at timestamptz DEFAULT now(), whop_verified_at timestamptz);
    CREATE TABLE user_roles(user_id uuid, role public.app_role);
    CREATE TABLE tasks(id uuid PRIMARY KEY, client_id uuid, locked_by uuid, title text, description text, category text, price numeric, approved_price numeric, hourly_rate numeric, pricing_type text, deadline timestamptz, created_at timestamptz DEFAULT now(), status text, urgent boolean, taken_down_at timestamptz, preferred_worker_id uuid, payment_reference text);
    CREATE TABLE pending_task_posts(id uuid PRIMARY KEY, client_id uuid, task_id uuid, reopen_request_id uuid, quote_offer_id uuid, preferred_worker_id uuid);
    CREATE TABLE task_negotiations(worker_id uuid, started_at timestamptz);
    CREATE TABLE earnings_ledger(worker_id uuid, task_id uuid, created_at timestamptz);
    INSERT INTO profiles(user_id,name,email,phone,country,state,city) VALUES ('${client}','PRIVATE_NAME','private@client.test','+91 98765 43210','in','Karnataka','PRIVATE_CITY'),('${worker}','Worker','w@w.test',NULL,'GB',NULL,NULL);
    INSERT INTO profiles(user_id,name,country,banned_at) VALUES ('${banned}','Banned','US',now());
    INSERT INTO tasks(id,client_id,title,description,category,price,status,payment_reference) VALUES
      ('${u(10)}','${client}','Build a site, mail me at boss@corp.com','Call +1 (415) 555-0199 or visit https://corp.com/brief and www.corp.io. Telegram @bossman. Need a landing page.','Design',500,'open','whop:pay_SECRET'),
      ('${u(11)}','${client}','Existing task never shared','Hidden','Design',50,'open',NULL),
      ('${u(12)}','${client}','Assigned later','x','Design',50,'open',NULL),
      ('${u(13)}','${client}','Invitation only','x','Design',50,'open',NULL),
      ('${u(14)}','${banned}','From a banned client','x','Design',50,'open',NULL),
      ('${u(15)}','${client}','Finished','x','Design',50,'approved',NULL);
    UPDATE tasks SET preferred_worker_id='${worker}' WHERE id='${u(13)}';
    UPDATE tasks SET locked_by='${worker}' WHERE id='${u(15)}';
  `);
  await db.exec(readFileSync(new URL('../../../.lovable/sql/public_connecting.sql', import.meta.url), 'utf8'));
  await db.exec(`
    CREATE SCHEMA realtime;
    CREATE TABLE realtime.messages(topic text);
    CREATE TABLE public.test_public_rings(payload jsonb, event text, topic text, private boolean);
    CREATE FUNCTION realtime.topic() RETURNS text LANGUAGE sql AS $$SELECT 'public-explore'::text$$;
    CREATE FUNCTION realtime.send(payload jsonb, event text, topic text, private boolean) RETURNS void LANGUAGE sql AS $$INSERT INTO public.test_public_rings VALUES(payload,event,topic,private)$$;
    ALTER TABLE public.profiles ADD COLUMN deactivated_at timestamptz;
  `);
  await db.exec(readFileSync(new URL('../../../drizzle/migrations/0168_public_preview_live_updates.sql', import.meta.url), 'utf8'));
  await db.exec(`INSERT INTO public_task_listings(task_id) VALUES ('${u(10)}'),('${u(12)}'),('${u(13)}'),('${u(14)}')`);
});
afterAll(async () => { await db.close(); });

it('shows a visitor only the allowlisted, cleaned preview of shared open tasks', async () => {
  const result = await explore();
  expect(result.enabled).toBe(true);
  expect(result.tasks.map(t => t.category)).toEqual(['Design', 'Design']);
  const t = result.tasks.find(x => x.title.startsWith('Build'))!;
  expect(Object.keys(t).sort()).toEqual(['budget', 'category', 'country', 'currency', 'deadline', 'id', 'preview', 'pricing_type', 'status', 'title']);
  expect(t).toMatchObject({ budget: 500, currency: 'USD', pricing_type: 'fixed', country: 'IN' });
  const text = JSON.stringify(result);
  expect(text).not.toMatch(/boss@corp|corp\.com|corp\.io|555-0199|@bossman|PRIVATE_|private@client|98765|Karnataka|whop:pay/);
  expect(text).not.toContain(u(10)); // the private task number is never sent
  expect(t.preview).toContain('Need a landing page.');
});
it('leaves out existing tasks the client never shared, invitation-only tasks and banned clients', async () => {
  const titles = (await explore()).tasks.map(t => t.title);
  expect(titles).not.toContain('Existing task never shared');
  expect(titles).not.toContain('Invitation only');
  expect(titles).not.toContain('From a banned client');
});
it('removes the preview as soon as the task is assigned, cancelled or taken down', async () => {
  for (const change of [`status='locked'`, `status='cancelled'`, `status='open', taken_down_at=now()`, `taken_down_at=NULL, deadline=now() - interval '1 hour'`]) {
    await db.exec(`UPDATE tasks SET ${change} WHERE id='${u(12)}'`);
    expect((await explore()).tasks.map(t => t.title)).not.toContain('Assigned later');
  }
});
it('hides small totals instead of showing zeros', async () => { expect((await explore()).stats).toEqual({}); });
it('lets only the task client switch the preview, and only for an open task', async () => {
  await as(worker);
  await expect(db.query(`SELECT set_task_public_listing('${u(11)}', true)`)).rejects.toThrow('Task not found');
  await as(client);
  await expect(db.query(`SELECT set_task_public_listing('${u(15)}', true)`)).rejects.toThrow('Only an open task');
  await db.query(`SELECT set_task_public_listing('${u(11)}', true)`);
  expect((await explore()).tasks.map(t => t.title)).toContain('Existing task never shared');
  await db.query(`SELECT set_task_public_listing('${u(11)}', false)`);
  expect((await explore()).tasks.map(t => t.title)).not.toContain('Existing task never shared');
  await as(null);
});
it('makes a new standard post public by default, respects the opt-out, and never lists invitation-only posts', async () => {
  await db.exec(`INSERT INTO tasks(id,client_id,title,description,category,price,status) VALUES ('${u(20)}','${client}','New default','d','Design',40,'open'),('${u(21)}','${client}','New opted out','d','Design',40,'open'),('${u(22)}','${client}','New private','d','Design',40,'open');
    INSERT INTO pending_task_posts(id,client_id) VALUES ('${u(30)}','${client}'),('${u(31)}','${client}');
    INSERT INTO pending_task_posts(id,client_id,preferred_worker_id) VALUES ('${u(32)}','${client}','${worker}');`);
  await as(worker);
  await expect(db.query(`SELECT set_post_public_preview('${u(31)}', false)`)).rejects.toThrow('Task post not found');
  await as(client);
  await db.query(`SELECT set_post_public_preview('${u(31)}', false)`);
  await as(null);
  await db.exec(`UPDATE pending_task_posts SET task_id='${u(20)}' WHERE id='${u(30)}'; UPDATE pending_task_posts SET task_id='${u(21)}' WHERE id='${u(31)}'; UPDATE pending_task_posts SET task_id='${u(22)}' WHERE id='${u(32)}';`);
  const titles = (await explore()).tasks.map(t => t.title);
  expect(titles).toContain('New default');
  expect(titles).not.toContain('New opted out');
  expect(titles).not.toContain('New private');
});
it('returns the chosen task after sign-in only while it is still public, and never to its own client', async () => {
  const pid = (await explore()).tasks.find(t => t.title === 'New default')!.id;
  await expect(db.query(`SELECT resolve_public_task('${pid}')`)).rejects.toThrow('Sign in required');
  await as(worker);
  expect((await db.query<{ v: string }>(`SELECT resolve_public_task('${pid}') AS v`)).rows[0].v).toBe(u(20));
  await db.exec(`UPDATE tasks SET status='locked' WHERE id='${u(20)}'`);
  expect((await db.query<{ v: string | null }>(`SELECT resolve_public_task('${pid}') AS v`)).rows[0].v).toBeNull();
  await db.exec(`UPDATE tasks SET status='open' WHERE id='${u(20)}'`);
  await as(client);
  expect((await db.query<{ v: string | null }>(`SELECT resolve_public_task('${pid}') AS v`)).rows[0].v).toBeNull();
  await as(null);
});
it('shares a completed journey as category and countries only, and a revoked link stops working', async () => {
  await as(worker);
  await expect(db.query(`SELECT create_journey_share('${u(10)}')`)).rejects.toThrow('Only a completed project of your own');
  const id = (await db.query<{ v: string }>(`SELECT create_journey_share('${u(15)}') AS v`)).rows[0].v;
  expect((await db.query<{ v: string }>(`SELECT create_journey_share('${u(15)}') AS v`)).rows[0].v).toBe(id);
  await as(null);
  const card = (await db.query<{ v: Record<string, unknown> }>(`SELECT public_journey('${id}') AS v`)).rows[0].v;
  expect(card).toEqual({ category: 'Design', worker_country: 'GB', client_country: 'IN', status: 'completed' });
  await as(client);
  await expect(db.query(`SELECT revoke_journey_share('${id}')`)).rejects.toThrow('Shared journey not found');
  await as(worker);
  await db.query(`SELECT revoke_journey_share('${id}')`);
  await as(null);
  expect((await db.query<{ v: unknown }>(`SELECT public_journey('${id}') AS v`)).rows[0].v).toBeNull();
});
it('counts a funnel step once per visitor and ignores unknown steps and personal data in labels', async () => {
  const v = u(99);
  for (let i = 0; i < 3; i++) await db.query(`SELECT track_funnel_event('homepage_view', '${v}', 'client', 'LinkedIn', 'someone@example.com')`);
  await db.query(`SELECT track_funnel_event('anything_else', '${v}')`);
  const { rows } = await db.query<{ name: string; role: string; source: string; campaign: string | null }>('SELECT name, role, source, campaign FROM funnel_events');
  expect(rows).toEqual([{ name: 'homepage_view', role: 'client', source: 'linkedin', campaign: null }]);
  await expect(db.query('SELECT admin_funnel_report(30)')).rejects.toThrow('Staff only');
});
it('hides everything when the public globe is switched off', async () => {
  await db.exec(`UPDATE platform_config SET enabled=false WHERE key='public_connecting_enabled'`);
  expect(await explore()).toEqual({ enabled: false, tasks: [], stats: {} });
});
it('rings once per bulk preview switch, carries no private data, and ignores unchanged switches', async () => {
  await db.exec(`TRUNCATE test_public_rings; UPDATE public_task_listings SET listed=false WHERE listed=true;`);
  expect((await db.query('SELECT * FROM test_public_rings')).rows).toEqual([{ payload: {}, event: 'ring', topic: 'public-explore', private: true }]);
  await db.exec(`TRUNCATE test_public_rings; UPDATE public_task_listings SET listed=false;`);
  expect((await db.query('SELECT * FROM test_public_rings')).rows).toEqual([]);
});
it('rings when a listed project becomes unavailable or its client loses public eligibility', async () => {
  await db.exec(`UPDATE public_task_listings SET listed=true WHERE task_id='${u(10)}'; TRUNCATE test_public_rings; UPDATE tasks SET status='locked' WHERE id='${u(10)}';`);
  expect((await db.query('SELECT * FROM test_public_rings')).rows).toHaveLength(1);
  await db.exec(`TRUNCATE test_public_rings; UPDATE profiles SET deactivated_at=now() WHERE user_id='${client}';`);
  expect((await db.query('SELECT * FROM test_public_rings')).rows).toHaveLength(1);
  await db.exec(`TRUNCATE test_public_rings; UPDATE profiles SET name='Unpublished name change' WHERE user_id='${client}';`);
  expect((await db.query('SELECT * FROM test_public_rings')).rows).toEqual([]);
});
