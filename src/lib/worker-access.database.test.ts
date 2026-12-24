import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, expect, it } from 'vitest';

let db: PGlite;
const member = '00000000-0000-4000-8000-000000000001';
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE TABLE public.profiles(user_id uuid PRIMARY KEY, plan text, worker_plan text, active_role text);
    CREATE TABLE public.user_roles(user_id uuid, role text);
    CREATE FUNCTION public.active_role(_uid uuid) RETURNS text LANGUAGE sql STABLE AS $$
      SELECT active_role FROM public.profiles WHERE user_id=_uid
    $$;
    INSERT INTO public.profiles VALUES('${member}','free','free','worker');
    INSERT INTO public.user_roles VALUES('${member}','client'),('${member}','worker');
  `);
  await db.exec(readFileSync('drizzle/migrations/0169_free_worker_quotation_access.sql', 'utf8'));
});
afterAll(async () => { await db.close(); });
const access = async (uid: string | null = member) =>
  (await db.query<{ allowed: boolean }>('SELECT public.quote_access($1) allowed', [uid])).rows[0].allowed;

it('grants Free workers quotation access without changing their plan', async () => {
  expect(await access()).toBe(true);
  expect((await db.query<{ plan: string; worker_plan: string }>('SELECT plan, worker_plan FROM public.profiles')).rows[0])
    .toEqual({ plan: 'free', worker_plan: 'free' });
});
it('does not carry worker access into the Free client view', async () => {
  await db.exec(`UPDATE public.profiles SET active_role='client'`);
  expect(await access()).toBe(false);
  await db.exec(`UPDATE public.profiles SET plan='pro'`);
  expect(await access()).toBe(true);
  await db.exec(`UPDATE public.profiles SET active_role='worker',plan='free'`);
  expect(await access()).toBe(true);
});
it('requires a real worker role, not just a worker preference', async () => {
  await db.exec(`DELETE FROM public.user_roles WHERE role='worker'`);
  expect(await access()).toBe(false);
});
it('denies missing accounts and anonymous access', async () => {
  expect(await access(null)).toBe(false);
  expect(await access('00000000-0000-4000-8000-000000000099')).toBe(false);
});