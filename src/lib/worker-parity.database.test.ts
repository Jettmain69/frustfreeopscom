import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const client = '00000000-0000-4000-8000-000000000001';
const worker = '00000000-0000-4000-8000-000000000002';
const other = '00000000-0000-4000-8000-000000000003';
let db: PGlite;
const as = (id: string) => db.query("SELECT set_config('app.user_id',$1,false)", [id]);
const one = async <T,>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
type Note = { worker_id: string; kind: string; body: string; read_at: Date | null; cleared_at: Date | null };
const notes = async (kind: string, taskId: string) => (await db.query<Note>('SELECT * FROM public.worker_notifications WHERE kind=$1 AND task_id=$2 ORDER BY worker_id', [kind, taskId])).rows;
const newTask = async (status: string, lockedBy: string | null = worker) => (await one<{ id: string }>("INSERT INTO public.tasks(client_id,title,description,status,locked_by) VALUES($1,'Logo','Design a logo',$2::public.task_status,$3) RETURNING id", [client, status, lockedBy])).id;
const message = (taskId: string, sender: string, name: string) => db.query("INSERT INTO public.task_messages(task_id,sender_id,sender_name,body) VALUES($1,$2,$3,'Hello')", [taskId, sender, name]);

describe('worker disputes, client profile and message alerts', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
      CREATE TYPE public.task_status AS ENUM ('open','locked','submitted','approved','disputed','resolved','payment_due','agreement_pending','scheduling_open','price_finalized');
      CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,name text,email text,phone text,avatar_url text,country text,created_at timestamptz DEFAULT now(),last_seen_at timestamptz,business_name text,typical_needs text,identity_verification_status text DEFAULT 'unverified');
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,description text,status public.task_status,locked_by uuid,flagged_for_admin boolean NOT NULL DEFAULT false,dispute_reason text,support_alerted_at timestamptz);
      CREATE TABLE public.task_assignments(task_id uuid,worker_id uuid);
      CREATE TABLE public.task_agreements(task_id uuid,worker_id uuid);
      CREATE TABLE public.task_negotiations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,worker_id uuid);
      CREATE TABLE public.task_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,negotiation_id uuid,sender_id uuid,sender_name text,body text);
      CREATE TABLE public.ratings(task_id uuid,ratee_id uuid,factor_average numeric,status text DEFAULT 'approved',created_at timestamptz DEFAULT now());
      CREATE TABLE public.worker_notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),worker_id uuid,task_id uuid,kind text,title text,body text,read_at timestamptz,cleared_at timestamptz,created_at timestamptz DEFAULT now(),UNIQUE(worker_id,task_id,kind),CONSTRAINT worker_notifications_kind_check CHECK (kind IN ('work_submitted')));
      CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE FUNCTION public.rating_is_visible(_status text,_created_at timestamptz) RETURNS boolean LANGUAGE sql AS $$ SELECT _status <> 'held' $$;
      CREATE FUNCTION public.public_worker_rating(_worker_id uuid) RETURNS numeric LANGUAGE sql AS $$ SELECT coalesce(round(avg(r.factor_average),2),0) FROM public.ratings r WHERE r.ratee_id=_worker_id $$;
    `);
    await db.exec(readFileSync('drizzle/migrations/0074_worker_parity_disputes_client_profile_message_alerts.sql', 'utf8'));
    await db.query("INSERT INTO public.profiles(user_id,name,email,phone,business_name,country) VALUES($1,'Cara','cara@example.com','+15550100','Cara Co','IN'),($2,'Wes','wes@example.com',NULL,NULL,'US'),($3,'Otto','otto@example.com',NULL,NULL,NULL)", [client, worker, other]);
  });

  it('lets the assigned worker raise a dispute on work in progress or awaiting review, and tells the client', async () => {
    for (const status of ['locked', 'submitted']) {
      const id = await newTask(status);
      await as(worker);
      const task = await one<{ status: string; dispute_reason: string; dispute_raised_by: string; flagged_for_admin: boolean }>("SELECT * FROM public.worker_raise_dispute($1,'The client stopped replying to me')", [id]);
      expect(task).toMatchObject({ status: 'disputed', dispute_reason: 'The client stopped replying to me', dispute_raised_by: worker, flagged_for_admin: true });
      const alerts = await notes('dispute_opened', id);
      expect(alerts.map(n => n.worker_id)).toEqual([client]);
      expect(alerts[0].body).toContain('The worker raised a dispute');
    }
  });

  it('refuses a worker dispute without a reason, from someone not assigned, or after approval', async () => {
    const id = await newTask('locked');
    await as(worker);
    await expect(db.query("SELECT public.worker_raise_dispute($1,'too short')", [id])).rejects.toThrow(/at least 10 characters/);
    await as(other);
    await expect(db.query("SELECT public.worker_raise_dispute($1,'I want to dispute this task')", [id])).rejects.toThrow(/not assigned to you/);
    await as(client);
    await expect(db.query("SELECT public.worker_raise_dispute($1,'I want to dispute this task')", [id])).rejects.toThrow(/not assigned to you/);
    const done = await newTask('approved');
    await as(worker);
    await expect(db.query("SELECT public.worker_raise_dispute($1,'I want to dispute this task')", [done])).rejects.toThrow(/in progress or awaiting review/);
    expect((await one<{ status: string }>('SELECT status FROM public.tasks WHERE id=$1', [id])).status).toBe('locked');
  });

  it('tells the worker when the client raises the dispute', async () => {
    const id = await newTask('submitted');
    await as(client);
    await db.query("UPDATE public.tasks SET status='disputed' WHERE id=$1", [id]);
    const alerts = await notes('dispute_opened', id);
    expect(alerts.map(n => n.worker_id)).toEqual([worker]);
    expect(alerts[0].body).toContain('The client raised a dispute');
  });

  it('notifies the other party of every chat message, in both directions, and never the sender', async () => {
    const id = await newTask('locked');
    await message(id, client, 'Cara');
    let alerts = await notes('new_message', id);
    expect(alerts.map(n => n.worker_id)).toEqual([worker]);
    expect(alerts[0].body).toContain('Cara sent you a message');
    await message(id, worker, 'Wes');
    alerts = await notes('new_message', id);
    expect(alerts.map(n => n.worker_id)).toEqual([client, worker]);
    expect(alerts.find(n => n.worker_id === client)!.body).toContain('Wes sent you a message');
  });

  it('brings a read message alert back as new when another message arrives', async () => {
    const id = await newTask('locked');
    await message(id, client, 'Cara');
    await db.query("UPDATE public.worker_notifications SET read_at=now() WHERE task_id=$1", [id]);
    await message(id, client, 'Cara');
    const alerts = await notes('new_message', id);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].read_at).toBeNull();
  });

  it('notifies an interested worker who is not yet assigned when the client writes in their conversation', async () => {
    const id = await newTask('open', null);
    const n = await one<{ id: string }>('INSERT INTO public.task_negotiations(task_id,worker_id) VALUES($1,$2) RETURNING id', [id, other]);
    await db.query("INSERT INTO public.task_messages(task_id,negotiation_id,sender_id,sender_name,body) VALUES($1,$2,$3,'Cara','Hi')", [id, n.id, client]);
    expect((await notes('new_message', id)).map(x => x.worker_id)).toEqual([other]);
  });

  it("shows a client's profile to a worker on their task, without email or phone, and to nobody else", async () => {
    const id = await newTask('approved');
    await db.query("INSERT INTO public.ratings(task_id,ratee_id,factor_average) VALUES($1,$2,4),($1,$3,2)", [id, client, worker]);
    await as(worker);
    const { p } = await one<{ p: Record<string, unknown> }>('SELECT public.client_public_profile($1) p', [client]);
    expect(p).toMatchObject({ name: 'Cara', business_name: 'Cara Co', country: 'IN', verified: false, rating_avg: 4, rating_count: 1 });
    expect(Number(p.tasks_completed)).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(p)).not.toMatch(/cara@example\.com|15550100/);
    await as(other);
    await expect(db.query('SELECT public.client_public_profile($1)', [client])).rejects.toThrow(/once you are assigned/);
    await as('');
    await expect(db.query('SELECT public.client_public_profile($1)', [client])).rejects.toThrow(/Sign in required/);
  });

  it("gives the client the worker's rating and how many ratings it is based on, and hides it from strangers", async () => {
    await as(client);
    const { s } = await one<{ s: { name: string; rating_avg: number; rating_count: number } }>('SELECT public.worker_rating_summary($1) s', [worker]);
    expect(s).toEqual({ name: 'Wes', rating_avg: 2, rating_count: 1 });
    await as(other);
    expect((await one<{ s: unknown }>('SELECT public.worker_rating_summary($1) s', [worker]))?.s ?? null).toBeNull();
  });
});
