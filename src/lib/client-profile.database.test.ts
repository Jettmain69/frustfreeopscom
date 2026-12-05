import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';

const client = '00000000-0000-4000-8000-000000000001';
const worker = '00000000-0000-4000-8000-000000000002';
const other = '00000000-0000-4000-8000-000000000003';
const sql = readFileSync(new URL('../../drizzle/migrations/0090_client_profile_completion_two_step_approval.sql', import.meta.url), 'utf8');
const routine = (name: string) => { const start = sql.indexOf(`CREATE FUNCTION public.${name}(`); if (start < 0) throw new Error(`Missing ${name}`); return sql.slice(start, sql.indexOf('$$;', start) + 3); };
let db: PGlite;
const asUser = async (id: string) => { await db.exec('RESET ROLE'); await db.query("SELECT set_config('app.uid',$1,false)", [id]); await db.exec('SET ROLE authenticated'); };

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO authenticated;
    CREATE TYPE public.app_role AS ENUM ('client','worker');
    CREATE TYPE public.task_status AS ENUM ('open','locked','submitted','approved','resolved');
    CREATE TABLE public.profiles(user_id uuid PRIMARY KEY, business_name text, typical_needs text, industry text, business_description text);
    CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
    CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), client_id uuid, status public.task_status, would_rehire boolean, rehire_comment text);
    INSERT INTO public.profiles(user_id) VALUES ('${client}'),('${worker}'),('${other}');
    INSERT INTO public.user_roles VALUES ('${client}','client'),('${worker}','worker'),('${other}','client');
    INSERT INTO public.tasks(id,client_id,status) VALUES
      ('10000000-0000-4000-8000-000000000001','${client}','approved'),
      ('10000000-0000-4000-8000-000000000002','${client}','submitted');
  `);
  await db.exec(routine('save_client_profile_details'));
  await db.exec(routine('answer_rehire_question'));
  await db.exec('GRANT EXECUTE ON FUNCTION public.save_client_profile_details(text,text,text,text), public.answer_rehire_question(uuid,boolean,text) TO authenticated');
}, 30000);
afterAll(async () => { await db?.close(); });

it('lets a client fill the profile step by step', async () => {
  await asUser(client);
  await db.query("SELECT public.save_client_profile_details('  Acme Studio ',NULL,NULL,NULL)");
  await db.exec('RESET ROLE');
  expect((await db.query("SELECT business_name,industry,business_description,typical_needs FROM public.profiles WHERE user_id=$1", [client])).rows[0]).toEqual({ business_name: 'Acme Studio', industry: null, business_description: null, typical_needs: null });
  await asUser(client);
  await db.query("SELECT public.save_client_profile_details('Acme Studio','Marketing & Advertising','We run paid social campaigns for small shops.','Video editing and reporting.')");
  await db.exec('RESET ROLE');
  expect((await db.query<{ industry: string }>("SELECT industry FROM public.profiles WHERE user_id=$1", [client])).rows[0].industry).toBe('Marketing & Advertising');
});
it('refuses workers and over-long text', async () => {
  await asUser(worker);
  await expect(db.query("SELECT public.save_client_profile_details('Acme',NULL,NULL,NULL)")).rejects.toThrow('Clients only');
  await asUser(client);
  await expect(db.query("SELECT public.save_client_profile_details('A',NULL,NULL,NULL)")).rejects.toThrow('2-120');
  await expect(db.query("SELECT public.save_client_profile_details('Acme',NULL,repeat('x',1501),NULL)")).rejects.toThrow('too long');
});
it('takes the hire-again answer only after approval, from the task client, once', async () => {
  await asUser(client);
  await expect(db.query("SELECT public.answer_rehire_question('10000000-0000-4000-8000-000000000002',true,NULL)")).rejects.toThrow('Approve the work');
  await asUser(other);
  await expect(db.query("SELECT public.answer_rehire_question('10000000-0000-4000-8000-000000000001',true,NULL)")).rejects.toThrow('Approve the work');
  await asUser(client);
  await expect(db.query("SELECT public.answer_rehire_question('10000000-0000-4000-8000-000000000001',NULL,NULL)")).rejects.toThrow('Yes or No');
  await db.query("SELECT public.answer_rehire_question('10000000-0000-4000-8000-000000000001',false,'  Late replies ')");
  await db.exec('RESET ROLE');
  expect((await db.query("SELECT would_rehire,rehire_comment FROM public.tasks WHERE id='10000000-0000-4000-8000-000000000001'")).rows[0]).toEqual({ would_rehire: false, rehire_comment: 'Late replies' });
  await asUser(client);
  await expect(db.query("SELECT public.answer_rehire_question('10000000-0000-4000-8000-000000000001',true,NULL)")).rejects.toThrow('already answered');
});
