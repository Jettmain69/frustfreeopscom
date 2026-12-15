import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { canPayForPost } from './milestones';

const client = '00000000-0000-4000-8000-000000000003';
const worker = '00000000-0000-4000-8000-000000000004';
const other = '00000000-0000-4000-8000-000000000005';
let db: PGlite;
const as = (id: string) => db.query("SELECT set_config('app.user_id',$1,false)", [id]);
const read = (name: string) => readFileSync(new URL(`../../drizzle/migrations/${name}`, import.meta.url), 'utf8');
const slice = (sql: string, start: string, end: string) => { const i = sql.indexOf(start); if (i < 0) throw new Error(`${start} not found`); return sql.slice(i, sql.indexOf(end, i) + end.length); };
const plan = (cents: number[]) => ({
  budget_cents: cents.reduce((a, b) => a + b, 0), total_hours: 6, confidence: 90, workload_ratio: 0.2, timezone: 'UTC', work_packages: [], analysis: {},
  ai_model: 'm', prompt_version: 'p', config_version: 'c', input_hash: 'i', blueprint_hash: 'hash-1',
  milestones: cents.map((c, k) => ({ sequence: k + 1, title: `Part ${k + 1}`, description: 'Do it', expected_output: 'Done', work_package_ids: [], estimated_hours: 3, allocation_cents: c, work_value: 0.5, target_date: null, acceptance_criteria: [{ id: 'c1', text: 'Works', source_quote: '' }], evidence_requirements: [], depends_on: [] })),
});
const newPost = async (price = 100) => (await db.query<{ id: string }>(`INSERT INTO public.pending_task_posts(client_id,title,description,category,price,platform_fee,deadline) VALUES ($1,'Logo','Design a logo','Design',$2,5,now()+interval '9 days') RETURNING id`, [client, price])).rows[0].id;
const pay = async (post: string, amount = 105) => (await db.query<{ id: string }>("SELECT (public.create_paid_task_internal($1, $2, 'whop:pay_abc')).id", [post, amount])).rows[0].id;
const plans = async (task: string) => (await db.query<{ version: number; status: string; worker_id: string | null; confirmed: boolean; accepted: boolean }>('SELECT version, status, worker_id, client_confirmed_at IS NOT NULL AS confirmed, worker_accepted_at IS NOT NULL AS accepted FROM public.project_blueprints WHERE task_id=$1 ORDER BY version', [task])).rows;
const publicPlan = async (task: string) => (await db.query<{ p: { milestones: { title: string }[] } | null }>('SELECT public.task_public_plan($1) AS p', [task])).rows[0].p;

describe('milestone plan prepared at posting', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
      CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
      CREATE FUNCTION public.feature_enabled(_key text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,description text,category text,min_price numeric,max_price numeric,price numeric,approved_price numeric,platform_fee numeric,protection_fee numeric,status text,deadline timestamptz,tags text[] DEFAULT '{}',urgent boolean DEFAULT false,paid_at timestamptz,payment_reference text,locked_by uuid,created_at timestamptz DEFAULT now());
      CREATE TABLE public.pending_task_posts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,description text,category text,price numeric,platform_fee numeric,deadline timestamptz,tags text[] NOT NULL DEFAULT '{}',urgent boolean NOT NULL DEFAULT false,status text NOT NULL DEFAULT 'awaiting_payment',task_id uuid,payment_reference text,created_at timestamptz DEFAULT now(),paid_at timestamptz);
      CREATE TABLE public.task_agreements(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,client_id uuid,worker_id uuid,status text NOT NULL DEFAULT 'pending',client_agreed_at timestamptz,worker_agreed_at timestamptz);
      CREATE TABLE public.blueprint_generation_runs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid NOT NULL,requested_by uuid,outcome text,created_at timestamptz DEFAULT now());
      CREATE FUNCTION public.milestone_notify(_user uuid, _task uuid, _kind text, _body text) RETURNS void LANGUAGE sql AS $$ SELECT $$;
    `);
    const base = read('0076_milestone_blueprints_module.sql');
    for (const name of ['milestone_max_price', 'milestone_revision_limit', 'milestone_eligible']) await db.exec(slice(base, `CREATE OR REPLACE FUNCTION public.${name}(`, '$$;'));
    for (const table of ['project_blueprints', 'blueprint_milestones']) await db.exec(slice(base, `CREATE TABLE public.${table} (`, '\n);'));
    await db.exec('CREATE UNIQUE INDEX project_blueprints_one_current ON public.project_blueprints(task_id) WHERE status IN (\'proposed\',\'agreed\');');
    for (const name of ['confirm_blueprint_internal', 'sync_blueprint_with_agreement']) await db.exec(slice(base, `CREATE OR REPLACE FUNCTION public.${name}(`, 'END $$;'));
    await db.exec(read('0081_milestone_plan_at_posting.sql').replace(/--> statement-breakpoint/g, ''));
    await db.exec(read('0124_remove_milestone_price_limit.sql').replace(/--> statement-breakpoint/g, ''));
    for (const trigger of ['project_blueprints_immutable', 'blueprint_milestones_immutable', 'task_agreements_sync_blueprint', 'tasks_void_blueprint_on_reopen']) await db.exec(slice(base, `CREATE TRIGGER ${trigger} `, ';'));
  }, 30000);
  afterAll(async () => { await db?.close(); });

  it('saves one plan on the unpaid post, only when its values add up to the task price', async () => {
    const post = await newPost();
    await expect(db.query('SELECT public.store_post_blueprint_internal($1,$2)', [post, plan([6000, 3000])])).rejects.toThrow('must equal the task price');
    await db.query('SELECT public.store_post_blueprint_internal($1,$2)', [post, plan([6000, 4000])]);
    await db.query('SELECT public.store_post_blueprint_internal($1,$2)', [post, plan([5000, 5000])]);
    const saved = await db.query<{ first: number; blueprint_status: string }>("SELECT (blueprint->'milestones'->0->>'allocation_cents')::int AS first, blueprint_status FROM public.pending_task_posts WHERE id=$1", [post]);
    expect(saved.rows[0]).toEqual({ first: 6000, blueprint_status: 'generated' });
  });

  it('lets only the posting client record the review, and only when a plan exists', async () => {
    const post = await newPost();
    await as(client);
    await expect(db.query('SELECT public.review_post_blueprint($1)', [post])).rejects.toThrow('no milestone plan to review');
    await db.query('SELECT public.store_post_blueprint_internal($1,$2)', [post, plan([10000])]);
    await as(other);
    await expect(db.query('SELECT public.review_post_blueprint($1)', [post])).rejects.toThrow('Task post not found');
  });

  it('puts the reviewed plan on the live task after payment, readable by every worker, and activates it with the accepted worker', async () => {
    const post = await newPost();
    await db.query('SELECT public.store_post_blueprint_internal($1,$2)', [post, plan([6000, 4000])]);
    await as(client);
    await db.query('SELECT public.review_post_blueprint($1)', [post]);
    const task = await pay(post);
    expect(await plans(task)).toEqual([{ version: 1, status: 'proposed', worker_id: null, confirmed: true, accepted: false }]);
    await as(other);
    expect((await publicPlan(task))?.milestones.map(m => m.title)).toEqual(['Part 1', 'Part 2']);

    // The client accepts a worker: the agreement attaches that worker; the worker agreeing activates the plan.
    await db.query("UPDATE public.tasks SET status='agreement_pending' WHERE id=$1", [task]);
    const agreement = (await db.query<{ id: string }>('INSERT INTO public.task_agreements(task_id,client_id,worker_id) VALUES ($1,$2,$3) RETURNING id', [task, client, worker])).rows[0].id;
    expect(await plans(task)).toEqual([{ version: 1, status: 'proposed', worker_id: worker, confirmed: true, accepted: false }]);
    expect(await publicPlan(task)).toBeNull(); // no longer an open task: outsiders stop seeing it
    await db.query('UPDATE public.task_agreements SET worker_agreed_at=now() WHERE id=$1', [agreement]);
    expect(await plans(task)).toEqual([{ version: 1, status: 'agreed', worker_id: worker, confirmed: true, accepted: true }]);
    const owners = await db.query<{ worker_id: string }>('SELECT DISTINCT worker_id FROM public.blueprint_milestones WHERE task_id=$1', [task]);
    expect(owners.rows).toEqual([{ worker_id: worker }]);
    await expect(db.query('UPDATE public.project_blueprints SET worker_id=$2 WHERE task_id=$1', [task, other])).rejects.toThrow('cannot be edited');

    // The worker leaves and the task reopens: their plan stays as history and the same plan opens for the next worker.
    await db.query("UPDATE public.tasks SET status='open' WHERE id=$1", [task]);
    expect(await plans(task)).toEqual([
      { version: 1, status: 'void', worker_id: worker, confirmed: true, accepted: true },
      { version: 2, status: 'proposed', worker_id: null, confirmed: true, accepted: false },
    ]);
    expect((await publicPlan(task))?.milestones).toHaveLength(2);
  });

  it('still makes the paid task live when its plan cannot be attached', async () => {
    const post = await newPost();
    await db.query("UPDATE public.pending_task_posts SET blueprint=$2 WHERE id=$1", [post, { ...plan([10000]), milestones: [{ sequence: 1, title: 'Broken', allocation_cents: 0 }] }]);
    const task = await pay(post);
    const live = await db.query<{ status: string }>('SELECT status FROM public.tasks WHERE id=$1', [task]);
    expect(live.rows[0].status).toBe('open');
    expect(await plans(task)).toEqual([]);
  });

  it('opens payment only once a plan exists for fixed-price tasks of any price', async () => {
    expect(canPayForPost({ price: 120, hasPlan: false })).toBe(false);
    expect(canPayForPost({ price: 120, hasPlan: true })).toBe(true);
    expect(canPayForPost({ price: 399.5, hasPlan: false })).toBe(false);
    expect(canPayForPost({ price: 399.5, hasPlan: true })).toBe(true);
    expect(canPayForPost({ price: 1500, hasPlan: false })).toBe(false);
    const post = await newPost(1000);
    await db.query('SELECT public.store_post_blueprint_internal($1,$2)', [post, plan([25000, 25000, 25000, 25000])]);
    const task = await pay(post, 1005);
    expect((await publicPlan(task))?.milestones).toHaveLength(4);
  });
});
