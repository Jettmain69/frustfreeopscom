import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeEach, expect, it } from 'vitest';

const first = '00000000-0000-4000-8000-000000000001';
const second = '00000000-0000-4000-8000-000000000002';
let db: PGlite;
async function asUser(id: string) {
  await db.exec('RESET ROLE');
  await db.query("SELECT set_config('app.user_id',$1,false)", [id]);
  await db.exec('SET ROLE authenticated');
}
async function claim() { return (await db.query<{ allowed: boolean }>('SELECT public.claim_pro_upsell() allowed')).rows[0].allowed; }
beforeEach(async () => {
  await db?.close(); db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO authenticated;
    CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,plan text DEFAULT 'free');
    INSERT INTO public.profiles(user_id) VALUES('${first}'),('${second}');
  `);
  await db.exec(readFileSync(new URL('../../drizzle/migrations/0035_pro_upsell_frequency.sql', import.meta.url), 'utf8'));
  await asUser(first);
}, 30000);
afterAll(async () => { await db?.close(); });

it('persists last_shown_at and denies an immediate repeat', async () => {
  expect(await claim()).toBe(true);
  expect(await claim()).toBe(false);
  await db.exec('RESET ROLE');
  const row = (await db.query<{ count: number; shown: boolean }>('SELECT pro_upsell_daily_count AS count, pro_upsell_last_shown_at IS NOT NULL AS shown FROM public.profiles WHERE user_id=$1', [first])).rows[0];
  expect(row).toEqual({ count: 1, shown: true });
});
it('does not show again within 12 hours of the last dismissal', async () => {
  expect(await claim()).toBe(true);
  await db.query('SELECT public.dismiss_pro_upsell()');
  await db.exec("RESET ROLE; UPDATE public.profiles SET pro_upsell_last_shown_at=now()-interval '13 hours',pro_upsell_last_dismissed_at=now()-interval '11 hours 59 minutes';");
  await asUser(first); expect(await claim()).toBe(false);
  await db.exec("RESET ROLE; UPDATE public.profiles SET pro_upsell_last_dismissed_at=now()-interval '12 hours';");
  await asUser(first); expect(await claim()).toBe(true);
});
it('caps displays at two per UTC day even after cooldown', async () => {
  await db.exec("RESET ROLE; UPDATE public.profiles SET pro_upsell_day=(now() AT TIME ZONE 'UTC')::date,pro_upsell_daily_count=2,pro_upsell_last_shown_at=now()-interval '13 hours';");
  await asUser(first); expect(await claim()).toBe(false);
});
it('resets the daily count on a new day but preserves the dismissal cooldown', async () => {
  await db.exec("RESET ROLE; UPDATE public.profiles SET pro_upsell_day=(now() AT TIME ZONE 'UTC')::date-1,pro_upsell_daily_count=2,pro_upsell_last_dismissed_at=now()-interval '1 hour';");
  await asUser(first); expect(await claim()).toBe(false);
  await db.exec("RESET ROLE; UPDATE public.profiles SET pro_upsell_last_dismissed_at=now()-interval '13 hours';");
  await asUser(first); expect(await claim()).toBe(true);
  await db.exec('RESET ROLE');
  expect((await db.query<{ count: number }>('SELECT pro_upsell_daily_count AS count FROM public.profiles WHERE user_id=$1', [first])).rows[0].count).toBe(1);
});
it('never shows for Pro and never changes the plan', async () => {
  await db.exec("RESET ROLE; UPDATE public.profiles SET plan='pro';");
  await asUser(first); expect(await claim()).toBe(false);
  await db.query('SELECT public.dismiss_pro_upsell()');
  await db.exec('RESET ROLE');
  expect((await db.query<{ plan: string }>('SELECT plan FROM public.profiles WHERE user_id=$1', [first])).rows[0].plan).toBe('pro');
});
it('tracks each account independently and cannot update profiles directly', async () => {
  expect(await claim()).toBe(true);
  await db.query('SELECT public.dismiss_pro_upsell()');
  await asUser(second); expect(await claim()).toBe(true);
  await expect(db.query("UPDATE public.profiles SET plan='pro'")).rejects.toThrow('permission denied');
  await asUser(first); expect(await claim()).toBe(false);
});
it('rejects signed-out claims and denies anonymous function access', async () => {
  await asUser(''); await expect(claim()).rejects.toThrow('Sign in first');
  await db.exec('RESET ROLE; SET ROLE anon;');
  await expect(claim()).rejects.toThrow('permission denied');
});