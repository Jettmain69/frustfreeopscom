import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const worker = '22222222-2222-2222-2222-222222222222';
let db: PGlite;
describe('post expiry and continuous worker timers', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
      CREATE TYPE public.task_status AS ENUM ('open','locked','submitted','taken_down','agreement_pending');
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),status public.task_status DEFAULT 'open',pricing_type text DEFAULT 'hourly',urgent boolean DEFAULT true,deadline timestamptz,created_at timestamptz DEFAULT now(),locked_by uuid,active_negotiation_id uuid,taken_down_at timestamptz,taken_down_reason text,expired_at timestamptz);
      CREATE TABLE public.task_time_entries(task_id uuid,worker_id uuid,started_at timestamptz DEFAULT now(),ended_at timestamptz);
      CREATE TABLE public.client_task_drafts(source_task_id uuid UNIQUE);
      CREATE FUNCTION public.fast_task_window() RETURNS interval LANGUAGE sql AS $$ SELECT interval '24 hours' $$;
      CREATE FUNCTION public.task_is_urgent(boolean,timestamptz,timestamptz) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce($1,false) OR $2-$3<interval '24 hours' $$;
      CREATE FUNCTION public.save_no_pick_draft_internal(uuid) RETURNS void LANGUAGE sql AS $$ INSERT INTO public.client_task_drafts VALUES($1) ON CONFLICT DO NOTHING $$;`);
    const migration = readFileSync('drizzle/migrations/0114_continuous_worker_timer_and_hourly_post_expiry.sql', 'utf8');
    await db.exec(migration.slice(0, migration.indexOf('CREATE OR REPLACE FUNCTION public.open_task_board')));
    await db.exec(`ALTER TABLE public.tasks ADD COLUMN client_id uuid, ADD COLUMN title text;
      CREATE TABLE public.user_roles(user_id uuid,role text);
      CREATE TABLE public.task_negotiations(id uuid DEFAULT gen_random_uuid(),task_id uuid,worker_id uuid,client_id uuid,status text DEFAULT 'active');
      CREATE TABLE public.worker_notifications(worker_id uuid,task_id uuid,kind text,title text,body text,read_at timestamptz,created_at timestamptz DEFAULT now(),UNIQUE(worker_id,task_id,kind));
      CREATE FUNCTION public.worker_payout_verified(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
      CREATE FUNCTION public.release_expired_locks() RETURNS void LANGUAGE sql AS $$ SELECT $$;
      INSERT INTO public.user_roles VALUES('${worker}','worker');`);
    await db.exec(readFileSync('drizzle/migrations/0115_reject_interest_after_post_expiry.sql','utf8'));
    const previous = readFileSync('drizzle/migrations/0113_activity_transactions_search_pro_favorites_hourly_timer.sql', 'utf8');
    await db.exec(previous.slice(previous.indexOf('CREATE OR REPLACE FUNCTION public.sync_hourly_timer')));
  }, 30000);
  afterAll(async () => { await db?.close(); });
  const create = async (sql: string) => (await db.query<{id:string}>(`INSERT INTO public.tasks ${sql} RETURNING id`)).rows[0].id;
  it('takes down unpicked hourly posts after 24h even with a legacy deadline and keeps one reusable draft', async () => {
    const id = await create("(created_at,deadline) VALUES(now()-interval '24 hours',now()+interval '12 days')");
    await db.exec('SELECT public.expire_dashtask_posts(); SELECT public.expire_dashtask_posts();');
    const row = (await db.query<{status:string;taken_down_reason:string;expired_at:string}>('SELECT * FROM public.tasks WHERE id=$1',[id])).rows[0];
    expect(row.status).toBe('taken_down'); expect(row.taken_down_reason).toBe('No show/No picks'); expect(row.expired_at).not.toBeNull();
    expect((await db.query('SELECT * FROM public.client_task_drafts WHERE source_task_id=$1',[id])).rows).toHaveLength(1);
  });
  it('preserves unexpired and assigned hourly posts and uses the fixed-price client deadline', async () => {
    const fresh = await create("(created_at) VALUES(now()-interval '23 hours')");
    const assigned = await create(`(created_at,status,locked_by) VALUES(now()-interval '25 hours','locked','${worker}')`);
    const fixed = await create("(pricing_type,deadline) VALUES('fixed',now()-interval '1 second')");
    await db.exec('SELECT public.expire_dashtask_posts();');
    expect((await db.query<{status:string}>('SELECT status FROM public.tasks WHERE id IN ($1,$2)',[fresh,assigned])).rows.map(r=>r.status).sort()).toEqual(['locked','open']);
    expect((await db.query<{status:string}>('SELECT status FROM public.tasks WHERE id=$1',[fixed])).rows[0].status).toBe('taken_down');
  });
  it('rejects assignment and new interest on expired posts before cleanup', async () => {
    const id = await create("(created_at) VALUES(now()-interval '25 hours')");
    await expect(db.query('UPDATE public.tasks SET locked_by=$2,status=\'locked\' WHERE id=$1',[id,worker])).rejects.toThrow('post has expired');
    await expect(db.query('UPDATE public.tasks SET active_negotiation_id=gen_random_uuid() WHERE id=$1',[id])).rejects.toThrow('post has expired');
  });
  it('refuses a second worker after expiry even when an existing interest pointer would not change', async () => {
    const id = await create("(created_at,active_negotiation_id) VALUES(now()-interval '25 hours',gen_random_uuid())");
    await db.query("INSERT INTO public.task_negotiations(task_id,worker_id) VALUES($1,'33333333-3333-3333-3333-333333333333')",[id]);
    await db.query("SELECT set_config('test.uid',$1,false)",[worker]);
    await expect(db.query('SELECT public.start_task_negotiation($1)',[id])).rejects.toThrow('post has expired');
    expect((await db.query('SELECT * FROM public.task_negotiations WHERE task_id=$1',[id])).rows).toHaveLength(1);
    expect((await db.query('SELECT * FROM public.worker_notifications WHERE task_id=$1',[id])).rows).toHaveLength(0);
  });
  it('starts once on assignment, refuses manual stopping and stops automatically on submission', async () => {
    const id = await create('(created_at) VALUES(now())');
    await db.query('UPDATE public.tasks SET locked_by=$2,status=\'locked\' WHERE id=$1',[id,worker]);
    await db.query("SELECT set_config('test.uid',$1,false)",[worker]);
    await db.query('SELECT public.set_task_timer($1,true)',[id]);
    expect((await db.query('SELECT * FROM public.task_time_entries WHERE task_id=$1 AND ended_at IS NULL',[id])).rows).toHaveLength(1);
    await expect(db.query('SELECT public.set_task_timer($1,false)',[id])).rejects.toThrow('cannot be stopped manually');
    await db.query("SELECT set_config('test.uid','33333333-3333-3333-3333-333333333333',false)");
    await expect(db.query('SELECT public.set_task_timer($1,true)',[id])).rejects.toThrow('not your hourly task');
    await db.query("UPDATE public.tasks SET status='submitted' WHERE id=$1",[id]);
    expect((await db.query('SELECT * FROM public.task_time_entries WHERE task_id=$1 AND ended_at IS NULL',[id])).rows).toHaveLength(0);
  });
});