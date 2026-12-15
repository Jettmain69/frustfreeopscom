import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const client = '00000000-0000-4000-8000-000000000001';
const fresh = '00000000-0000-4000-8000-000000000002';
const other = '00000000-0000-4000-8000-000000000003';
const browse = readFileSync('drizzle/migrations/0128_worker_browse_before_payout_setup.sql', 'utf8');
const interest = readFileSync('drizzle/migrations/0115_reject_interest_after_post_expiry.sql', 'utf8');
const part = (sql: string, start: string, end: string) => { const i = sql.indexOf(start); if (i < 0) throw new Error(`Missing ${start}`); return sql.slice(i, sql.indexOf(end, i) + end.length); };
let db: PGlite;
const as = async (id: string) => { await db.exec('RESET ROLE'); await db.query("SELECT set_config('app.uid',$1,false)", [id]); await db.exec('SET ROLE authenticated'); };

describe('workers browse before linking a bank account (owner, 15 Dec 2026)', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
      GRANT USAGE ON SCHEMA auth TO authenticated;
      CREATE TYPE public.app_role AS ENUM ('client','worker');
      CREATE TYPE public.task_status AS ENUM ('open','locked');
      CREATE TABLE public.profiles(user_id uuid PRIMARY KEY, verified boolean NOT NULL DEFAULT false);
      CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,status public.task_status,locked_by uuid,deadline timestamptz,urgent boolean DEFAULT false,pricing_type text DEFAULT 'fixed',active_negotiation_id uuid,created_at timestamptz DEFAULT now());
      CREATE TABLE public.hidden_tasks(worker_id uuid, task_id uuid);
      CREATE TABLE public.task_negotiations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,worker_id uuid,client_id uuid,status text DEFAULT 'active');
      CREATE TABLE public.worker_notifications(worker_id uuid,task_id uuid,kind text,title text,body text,read_at timestamptz,created_at timestamptz DEFAULT now(),UNIQUE(worker_id,task_id,kind));
      CREATE FUNCTION public.task_is_urgent(boolean,timestamptz,timestamptz) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce($1,false) $$;
      CREATE FUNCTION public.plan_config() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
      CREATE FUNCTION public.release_expired_locks() RETURNS void LANGUAGE sql AS $$ SELECT $$;
      CREATE FUNCTION public.task_post_expires_at(text,boolean,timestamptz,timestamptz) RETURNS timestamptz LANGUAGE sql AS $$ SELECT NULL::timestamptz $$;
      CREATE FUNCTION public.worker_payout_verified(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT coalesce((SELECT verified FROM public.profiles WHERE user_id=_user_id),false) $$;
      ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
      GRANT SELECT ON public.tasks, public.user_roles TO authenticated;
      CREATE POLICY "Clients and workers can view eligible tasks" ON public.tasks FOR SELECT TO authenticated USING (false);
      INSERT INTO public.profiles VALUES ('${client}',false),('${fresh}',false),('${other}',true);
      INSERT INTO public.user_roles VALUES ('${client}','client'),('${fresh}','worker'),('${other}','worker');
      INSERT INTO public.tasks(client_id,title,status,locked_by) VALUES ('${client}','Open task','open',NULL),('${client}','Taken task','locked','${other}');
    `);
    await db.exec(part(browse, 'CREATE OR REPLACE FUNCTION public.worker_task_feed()', '$$;'));
    await db.exec(part(browse, 'ALTER POLICY', ';'));
    await db.exec(part(interest, 'CREATE OR REPLACE FUNCTION public.start_task_negotiation', '$$;'));
  }, 30000);
  afterAll(async () => { await db?.close(); });

  it('shows open tasks to a worker who has not linked a bank account', async () => {
    await as(fresh);
    const feed = (await db.query<{ f: { tasks: { title: string }[] } }>('SELECT public.worker_task_feed() f')).rows[0].f;
    expect(feed.tasks.map(t => t.title)).toEqual(['Open task']);
    expect((await db.query<{ title: string }>('SELECT title FROM public.tasks')).rows.map(r => r.title)).toEqual(['Open task']);
  });

  it('still refuses interest until payout details are complete, then accepts it', async () => {
    await as(fresh);
    const task = (await db.query<{ id: string }>("SELECT id FROM public.tasks WHERE status='open'")).rows[0].id;
    await expect(db.query('SELECT public.start_task_negotiation($1)', [task])).rejects.toThrow('payout verification');
    await db.exec('RESET ROLE');
    expect((await db.query('SELECT 1 FROM public.task_negotiations')).rows).toHaveLength(0);
    await db.query('UPDATE public.profiles SET verified=true WHERE user_id=$1', [fresh]);
    await as(fresh);
    expect((await db.query<{ status: string }>('SELECT status FROM public.start_task_negotiation($1)', [task])).rows[0].status).toBe('active');
  });

  it('keeps the task feed for workers only', async () => {
    await as(client);
    await expect(db.query('SELECT public.worker_task_feed()')).rejects.toThrow('Workers only');
  });
});
