import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';

let db: PGlite;

async function readAs(userId: string) {
  await db.exec('RESET ROLE');
  await db.query("SELECT set_config('app.user_id', $1, false)", [userId]);
  await db.exec('SET ROLE authenticated');
  return (await db.query('SELECT key, enabled FROM public.platform_config')).rows;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE authenticated;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('app.user_id', true), '')::uuid
    $$;
    GRANT USAGE ON SCHEMA auth TO authenticated;
    CREATE TABLE public.platform_config (
      key text PRIMARY KEY, enabled boolean NOT NULL DEFAULT false,
      description text, updated_at timestamptz DEFAULT now(), updated_by uuid
    );
    GRANT SELECT ON public.platform_config TO authenticated;
    ALTER TABLE public.platform_config ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Signed-in members can read platform flags"
      ON public.platform_config FOR SELECT TO authenticated USING (true);
    INSERT INTO public.platform_config (key, enabled, description) VALUES
      ('high_value_tasks_enabled', false, 'Internal launch notes'),
      ('private_operations_flag', true, 'Private operational details');
  `);
  await db.exec(readFileSync(new URL('../../drizzle/migrations/0065_restrict_platform_flag_reads.sql', import.meta.url), 'utf8'));
}, 30_000);

afterAll(async () => { await db?.close(); });

it('allows members to read only the required launch flag', async () => {
  expect(await readAs('00000000-0000-4000-8000-000000000001')).toEqual([
    { key: 'high_value_tasks_enabled', enabled: false },
  ]);
});

it('denies reads without an authenticated identity', async () => {
  expect(await readAs('')).toEqual([]);
});

it('keeps internal descriptions and change metadata private', async () => {
  await readAs('00000000-0000-4000-8000-000000000001');
  for (const column of ['description', 'updated_at', 'updated_by']) {
    await expect(db.query(`SELECT ${column} FROM public.platform_config`)).rejects.toThrow(/permission denied/);
  }
});

it('does not allow members to change the launch flag', async () => {
  await readAs('00000000-0000-4000-8000-000000000001');
  await expect(db.query("UPDATE public.platform_config SET enabled = true WHERE key = 'high_value_tasks_enabled'"))
    .rejects.toThrow(/permission denied/);
});