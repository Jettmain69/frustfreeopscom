import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const client = '00000000-0000-4000-8000-000000000001';
const worker = '00000000-0000-4000-8000-000000000002';
const other = '00000000-0000-4000-8000-000000000003';
const NOTICE = 'Share the project details, links, and files here. We recommend recording any meetings and logging work updates — this can help resolve disputes if one arises.';
let db: PGlite;
const as = (id: string) => db.query("SELECT set_config('app.user_id',$1,false)", [id]);
const one = async <T,>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
const count = async (sql: string, params: unknown[] = []) => Number((await one<{ n: string }>(`SELECT count(*) n FROM ${sql}`, params)).n);
type Post = { id: string; urgent: boolean; price: string; platform_fee: string };
type Task = { id: string; status: string; urgent: boolean; paid_at: Date | null; locked_by: string | null };
type Round = { id: string; status: string };
const startPost = async (deadline: string, urgent = false, price = 50) => { await as(client); return one<Post>(`SELECT * FROM public.start_task_post('Logo','Design a logo','Design',$1,now()+interval '${deadline}','{}',$2)`, [price, urgent]); };
const paidTask = async (deadline = '5 days', urgent = false) => { const post = await startPost(deadline, urgent); return one<Task>("SELECT * FROM public.create_paid_task_internal($1,54,'whop:pay_abc123')", [post.id]); };
const lock = (taskId: string, who = worker) => db.query("UPDATE public.tasks SET status='locked',locked_by=$2,locked_at=now() WHERE id=$1", [taskId, who]);
const board = async (fast: boolean) => { await as(worker); return (await one<{ b: { id: string }[] }>('SELECT public.open_task_board($1) b', [fast])).b.map(t => t.id); };

describe('urgent tasks, pay-first posting, worker decline and revision rounds', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
      CREATE TYPE public.app_role AS ENUM ('client','worker');
      CREATE TYPE public.task_status AS ENUM ('open','locked','submitted','approved','payment_due','agreement_pending','scheduling_open','pending_price_review');
      CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,name text,business_name text,typical_needs text,avatar_url text,access_revoked boolean NOT NULL DEFAULT false,payment_method_on_file boolean NOT NULL DEFAULT false);
      CREATE TABLE public.user_roles(user_id uuid,role public.app_role);
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,description text,category text,min_price numeric,max_price numeric,price numeric,approved_price numeric,platform_fee numeric,protection_fee numeric,status public.task_status,deadline timestamptz,tags text[] NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now(),paid_at timestamptz,payment_reference text,locked_by uuid,locked_at timestamptz,lock_expires_at timestamptz,premium_selected_worker_id uuid,revision_note text,active_negotiation_id uuid);
      CREATE TABLE public.submissions(task_id uuid,worker_id uuid);
      CREATE TABLE public.hidden_tasks(worker_id uuid,task_id uuid);
      CREATE TABLE public.task_agreements(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,client_id uuid,worker_id uuid,source text,status text DEFAULT 'pending',declined_by uuid,decided_at timestamptz,client_agreed_at timestamptz,worker_agreed_at timestamptz);
      CREATE TABLE public.worker_notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),worker_id uuid,task_id uuid,kind text,title text,body text,read_at timestamptz,cleared_at timestamptz,created_at timestamptz DEFAULT now(),UNIQUE(worker_id,task_id,kind),CONSTRAINT worker_notifications_kind_check CHECK (kind IN ('work_submitted')));
      CREATE FUNCTION public.fast_task_window() RETURNS interval LANGUAGE sql IMMUTABLE AS $$ SELECT interval '24 hours' $$;
      CREATE FUNCTION public.task_marketplace_fee(_price numeric) RETURNS numeric LANGUAGE sql AS $$ SELECT round(_price*0.08,2) $$;
      CREATE FUNCTION public.active_role(_user_id uuid) RETURNS public.app_role LANGUAGE sql AS $$ SELECT role FROM public.user_roles WHERE user_id=_user_id LIMIT 1 $$;
      CREATE FUNCTION public.worker_payout_verified(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
      CREATE FUNCTION public.plan_config() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
      CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE FUNCTION public.is_secure_link(_url text) RETURNS boolean LANGUAGE sql AS $$ SELECT _url ~* '^https://' $$;
      CREATE FUNCTION public.require_client_kyc() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
      CREATE TRIGGER require_client_kyc BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.require_client_kyc();
      INSERT INTO public.profiles(user_id,name,business_name,typical_needs) VALUES('${client}','Cleo','Cleo Co','Design help'),('${worker}','Wes',NULL,NULL),('${other}','Olga',NULL,NULL);
      INSERT INTO public.user_roles VALUES('${client}','client'),('${worker}','worker'),('${other}','worker');
    `);
    await db.exec(readFileSync('drizzle/migrations/0073_urgent_tag_pay_first_posts_decline_revision_rounds.sql', 'utf8'));
  });

  it('tags a task Urgent when its deadline is under 24 hours from posting, or when the client tags it', async () => {
    expect((await startPost('6 hours')).urgent).toBe(true);
    expect((await startPost('3 days')).urgent).toBe(false);
    expect((await startPost('3 days', true)).urgent).toBe(true);
  });

  it('only lets clients start a post, at a fixed price under $400', async () => {
    await as(worker);
    await expect(db.query("SELECT public.start_task_post('A','B','Design',50,now()+interval '2 days')")).rejects.toThrow('Clients only');
    await as(client);
    await expect(db.query("SELECT public.start_task_post('A','B','Design',400,now()+interval '2 days')")).rejects.toThrow('under $400');
  });

  it('creates no task until the payment is confirmed, then creates it live without a saved card', async () => {
    const post = await startPost('5 days');
    expect(await count('public.tasks WHERE title=$1 AND client_id=$2 AND paid_at IS NULL', ['Logo', client])).toBe(0);
    const before = await count('public.tasks');
    await expect(db.query("SELECT public.create_paid_task_internal($1,53.99,'whop:pay_abc123')", [post.id])).rejects.toThrow('less than the amount owed');
    await expect(db.query("SELECT public.create_paid_task_internal($1,54,'not-a-payment')", [post.id])).rejects.toThrow('Valid Whop funding confirmation');
    expect(await count('public.tasks')).toBe(before);
    const task = await one<Task>("SELECT * FROM public.create_paid_task_internal($1,54,'whop:pay_abc123')", [post.id]);
    expect(task.status).toBe('open');
    expect(task.paid_at).not.toBeNull();
    // A repeated webhook must not create a second task.
    const again = await one<Task>("SELECT * FROM public.create_paid_task_internal($1,54,'whop:pay_abc123')", [post.id]);
    expect(again.id).toBe(task.id);
    expect(await count('public.tasks')).toBe(before + 1);
  });

  it('lists urgent tasks only in Dashtask and never on Home or the worker open list', async () => {
    const urgent = await paidTask('6 hours');
    const tagged = await paidTask('5 days', true);
    const normal = await paidTask('5 days');
    expect(urgent.urgent).toBe(true);
    expect(tagged.urgent).toBe(true);
    const home = await board(false), dash = await board(true);
    expect(home).toContain(normal.id);
    expect(home).not.toContain(urgent.id);
    expect(home).not.toContain(tagged.id);
    expect(dash).toEqual(expect.arrayContaining([urgent.id, tagged.id]));
    expect(dash).not.toContain(normal.id);
    const feed = (await one<{ f: { tasks: { id: string }[] } }>('SELECT public.worker_task_feed() f')).f.tasks.map(t => t.id);
    expect(feed).toContain(normal.id);
    expect(feed).not.toContain(urgent.id);
  });

  it('shows the work-started message once to both sides when a task locks', async () => {
    const task = await paidTask();
    await lock(task.id);
    const rows = (await db.query<{ worker_id: string; body: string }>("SELECT worker_id, body FROM public.worker_notifications WHERE task_id=$1 AND kind='work_started'", [task.id])).rows;
    expect(rows.map(r => r.worker_id).sort()).toEqual([client, worker]);
    expect(rows.every(r => r.body === NOTICE)).toBe(true);
    await db.query("UPDATE public.tasks SET status='submitted' WHERE id=$1", [task.id]);
    await db.query("UPDATE public.tasks SET status='locked', revision_note='Fix the colours' WHERE id=$1", [task.id]);
    expect(await count("public.worker_notifications WHERE task_id=$1 AND kind='work_started'", [task.id])).toBe(2);
    expect(await count("public.worker_notifications WHERE task_id=$1 AND kind='revision_requested' AND worker_id=$2", [task.id, worker])).toBe(1);
  });

  it('lets the assigned worker decline, returning the task to open and telling the client', async () => {
    const task = await paidTask();
    await lock(task.id);
    await as(other);
    await expect(db.query('SELECT public.worker_decline_task($1)', [task.id])).rejects.toThrow('not assigned to you');
    await as(worker);
    const back = await one<Task>('SELECT * FROM public.worker_decline_task($1)', [task.id]);
    expect(back.status).toBe('open');
    expect(back.locked_by).toBeNull();
    expect(await count("public.worker_notifications WHERE task_id=$1 AND kind='worker_declined' AND worker_id=$2", [task.id, client])).toBe(1);
  });

  it('does not let a worker decline after submitting work', async () => {
    const task = await paidTask();
    await lock(task.id);
    await db.query('INSERT INTO public.submissions VALUES($1,$2)', [task.id, worker]);
    await as(worker);
    await expect(db.query('SELECT public.worker_decline_task($1)', [task.id])).rejects.toThrow('already submitted');
  });

  it('returns a declined invitation to open and notifies the client', async () => {
    const task = await paidTask();
    await db.query("UPDATE public.tasks SET status='agreement_pending' WHERE id=$1", [task.id]);
    const a = await one<{ id: string }>("INSERT INTO public.task_agreements(task_id,client_id,worker_id,source) VALUES($1,$2,$3,'direct') RETURNING id", [task.id, client, worker]);
    await as(worker);
    await db.query('SELECT public.respond_task_agreement($1,false)', [a.id]);
    expect((await one<Task>('SELECT * FROM public.tasks WHERE id=$1', [task.id])).status).toBe('open');
    expect(await count("public.worker_notifications WHERE task_id=$1 AND kind='worker_declined' AND worker_id=$2", [task.id, client])).toBe(1);
  });

  it('runs a revision round: client requests after approval, worker responds, client decides, both are notified', async () => {
    const task = await paidTask();
    await lock(task.id);
    await as(client);
    await expect(db.query("SELECT public.request_revision_round($1,'Change the font')", [task.id])).rejects.toThrow('submitted and approved');
    await db.query("UPDATE public.tasks SET status='approved' WHERE id=$1", [task.id]);
    const round = await one<Round>("SELECT * FROM public.request_revision_round($1,'Change the font')", [task.id]);
    expect(round.status).toBe('requested');
    expect(await count("public.worker_notifications WHERE task_id=$1 AND kind='revision_requested' AND worker_id=$2", [task.id, worker])).toBe(1);
    await expect(db.query("SELECT public.request_revision_round($1,'And the colour')", [task.id])).rejects.toThrow('current revision round');
    await expect(db.query('SELECT public.close_revision_round($1,true)', [round.id])).rejects.toThrow('not waiting for your decision');

    await as(other);
    await expect(db.query("SELECT public.respond_revision_round($1,'Done')", [round.id])).rejects.toThrow('not waiting for your response');
    await as(worker);
    await expect(db.query("SELECT public.respond_revision_round($1,'Done','http://insecure.example.com/x')", [round.id])).rejects.toThrow('https://');
    expect((await one<Round>("SELECT * FROM public.respond_revision_round($1,'Font changed','https://example.com/v2')", [round.id])).status).toBe('responded');
    expect(await count("public.worker_notifications WHERE task_id=$1 AND kind='revision_responded'", [task.id])).toBe(2);
    await expect(db.query('SELECT public.close_revision_round($1,true)', [round.id])).rejects.toThrow('not waiting for your decision');

    await as(client);
    expect((await one<Round>("SELECT * FROM public.close_revision_round($1,false,'Still not right')", [round.id])).status).toBe('declined');
    expect(await count("public.worker_notifications WHERE task_id=$1 AND kind='revision_decided'", [task.id])).toBe(2);
    // A decided round frees the client to ask again.
    expect((await one<Round>("SELECT * FROM public.request_revision_round($1,'One more try')", [task.id])).status).toBe('requested');
  });
});
