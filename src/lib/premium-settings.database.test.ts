import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';

let db: PGlite;
const client = '00000000-0000-4000-8000-000000000001';
const worker = '00000000-0000-4000-8000-000000000002';
const outsider = '00000000-0000-4000-8000-000000000003';
const admin = '00000000-0000-4000-8000-000000000004';

async function readAs(id: string) {
  await db.exec('RESET ROLE');
  await db.query("SELECT set_config('app.user_id',$1,false)", [id]);
  await db.exec('SET ROLE authenticated');
  return (await db.query<{ minimum_worker_rating: number }>('SELECT minimum_worker_rating FROM public.premium_settings')).rows;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE authenticated;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO authenticated;
    CREATE TYPE public.app_role AS ENUM ('client','worker');
    CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
    ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Read own role" ON public.user_roles FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));
    GRANT SELECT ON public.user_roles TO authenticated;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT auth.uid()='${admin}'::uuid $$;
    CREATE TABLE public.premium_settings(id boolean PRIMARY KEY, minimum_worker_rating numeric);
    GRANT SELECT ON public.premium_settings TO authenticated;
    ALTER TABLE public.premium_settings ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Signed in users read premium criteria" ON public.premium_settings FOR SELECT TO authenticated USING(true);
    INSERT INTO public.premium_settings VALUES(true,4.5);
    INSERT INTO public.user_roles VALUES('${client}','client'),('${worker}','worker');
  `);
  await db.exec(readFileSync(new URL('../../drizzle/migrations/0024_restrict_premium_settings_reads.sql', import.meta.url), 'utf8'));
}, 30000);
afterAll(async () => { await db?.close(); });

it('permits recognized clients and workers to read premium criteria', async () => {
  for (const id of [client, worker]) expect(await readAs(id)).toEqual([{ minimum_worker_rating: '4.5' }]);
});
it('denies signed-in accounts without a protected marketplace role', async () => {
  expect(await readAs(outsider)).toEqual([]);
});
it('denies requests without an authenticated identity', async () => {
  expect(await readAs('')).toEqual([]);
});
it('allows server-recognized admins without a marketplace role', async () => {
  expect(await readAs(admin)).toEqual([{ minimum_worker_rating: '4.5' }]);
});