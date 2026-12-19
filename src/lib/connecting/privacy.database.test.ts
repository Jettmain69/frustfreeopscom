import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Overview } from './geo';
let db: PGlite;
const me = '00000000-0000-0000-0000-000000000001', worker = '00000000-0000-0000-0000-000000000002';
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE SCHEMA auth;
    CREATE TYPE public.app_role AS ENUM ('client','worker');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT '${me}'::uuid$$;
    CREATE FUNCTION public.feature_enabled(text) RETURNS boolean LANGUAGE sql AS $$SELECT true$$;
    CREATE FUNCTION public.active_role(uuid) RETURNS public.app_role LANGUAGE sql AS $$SELECT 'client'::public.app_role$$;
    CREATE FUNCTION public.review_window() RETURNS interval LANGUAGE sql AS $$SELECT interval '24 hours'$$;
    CREATE FUNCTION public.task_post_expires_at(text,boolean,timestamptz,timestamptz) RETURNS timestamptz LANGUAGE sql AS $$SELECT null::timestamptz$$;
    CREATE TABLE profiles(user_id uuid, name text, country text, state text, city text, access_revoked boolean DEFAULT false);
    CREATE TABLE user_roles(user_id uuid, role public.app_role);
    CREATE TABLE tasks(id uuid, client_id uuid, locked_by uuid, title text, description text, category text, tags text[], approved_price numeric, price numeric, deadline timestamptz, created_at timestamptz DEFAULT now(), paid_at timestamptz, pricing_type text, hourly_rate numeric, max_hours numeric, platform_fee numeric, status text, urgent boolean, locked_at timestamptz, revision_note text);
    CREATE TABLE project_blueprints(task_id uuid, status text);
    CREATE TABLE task_negotiations(id uuid, task_id uuid, worker_id uuid, client_id uuid, status text, started_at timestamptz);
    CREATE TABLE hidden_tasks(worker_id uuid, task_id uuid);
    CREATE TABLE task_agreements(task_id uuid, worker_id uuid, status text, created_at timestamptz);
    CREATE TABLE submissions(task_id uuid, submitted_at timestamptz);
    CREATE TABLE earnings_ledger(id uuid, task_id uuid, worker_id uuid, created_at timestamptz, amount numeric, gross_amount numeric, commission_amount numeric);
    INSERT INTO profiles VALUES ('${me}','Client','IN','Karnataka','PRIVATE_CLIENT_CITY',false),('${worker}','Worker','IN','Karnataka','PRIVATE_WORKER_CITY',false);
    INSERT INTO tasks(id,client_id,locked_by,title,price,status) VALUES ('00000000-0000-0000-0000-000000000003','${me}','${worker}','Visible connection',10,'approved'),('00000000-0000-0000-0000-000000000004','${worker}','${worker}','Unrelated connection',10,'approved');
    INSERT INTO earnings_ledger VALUES ('00000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000003','${worker}',now(),9,10,1);
  `);
  await db.exec(readFileSync(new URL('../../../.lovable/sql/public_connecting_states.sql', import.meta.url), 'utf8'));
});
afterAll(async () => { await db.close(); });
it('returns state labels for own connections without any cities or unrelated relationships', async () => {
  const { rows } = await db.query<{ value: Overview }>('SELECT connecting_overview() AS value');
  const result = rows[0].value;
  expect(result.state).toBe('Karnataka');
  expect(result.connections).toHaveLength(1);
  expect(result.connections[0]).toMatchObject({ worker_state: 'Karnataka', client_state: 'Karnataka' });
  expect(JSON.stringify(result)).not.toMatch(/city|PRIVATE_/i);
});
it('refuses earnings belonging to another worker', async () => {
  await expect(db.query("SELECT connecting_earning('00000000-0000-0000-0000-000000000005')")).rejects.toThrow('Earning not found');
});
