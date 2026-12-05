import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const client = '00000000-0000-4000-8000-000000000001';
const workerA = '00000000-0000-4000-8000-000000000002';
const workerB = '00000000-0000-4000-8000-000000000003';
let db: PGlite;
const as = (id: string) => db.query("SELECT set_config('app.user_id',$1,false)", [id]);
const one = async <T,>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
type Task = { id: string; status: string; locked_by: string | null; revision_note: string | null; rejected_at: Date | null; auto_approved_at: Date | null; paid_at: Date | null; price: string };
type Neg = { id: string; status: string };

const migration = readFileSync('drizzle/migrations/0092_owner_list_6_dec.sql', 'utf8');
/** One function's definition from the migration, so the test runs the SQL that is deployed. */
const fn = (name: string) => {
  const match = migration.match(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}\\([\\s\\S]*?(\\$function\\$;|END \\$\\$;|\\$\\$;)`));
  if (!match) throw new Error(`${name} not found in the migration`);
  return match[0];
};
const openTask = async () => one<Task>("INSERT INTO public.tasks(client_id,title,price,status,paid_at,payment_reference,deadline) VALUES($1,'Logo',50,'open',now(),'whop:pay_1',now()+interval '5 days') RETURNING *", [client]);
const submittedTask = async (hoursAgo: number) => {
  const t = await one<Task>("INSERT INTO public.tasks(client_id,title,price,status,paid_at,payment_reference,locked_by) VALUES($1,'Logo',50,'submitted',now(),'whop:pay_1',$2) RETURNING *", [client, workerA]);
  await db.query(`INSERT INTO public.submissions(task_id,worker_id,submitted_at) VALUES($1,$2,now()-interval '${hoursAgo} hours')`, [t.id, workerA]);
  return t;
};
const task = (id: string) => one<Task>('SELECT * FROM public.tasks WHERE id=$1', [id]);

describe("owner's list of 6 Dec 2026: interest, reject, automatic approval, no decline", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
      CREATE TYPE public.app_role AS ENUM ('client','worker');
      CREATE TYPE public.task_status AS ENUM ('open','locked','submitted','approved','disputed','resolved');
      CREATE TABLE public.profiles(user_id uuid PRIMARY KEY, access_revoked boolean NOT NULL DEFAULT false);
      CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,price numeric,status public.task_status,deadline timestamptz,paid_at timestamptz,payment_reference text,
        locked_by uuid,locked_at timestamptz,lock_expires_at timestamptz,revision_note text,rejected_at timestamptz,auto_approved_at timestamptz,active_negotiation_id uuid,flagged_for_admin boolean DEFAULT false,
        dispute_reason text,dispute_deadline timestamptz,delivered_final_at timestamptz,support_alerted_at timestamptz,worker_revision_proposal text,worker_revision_proposed_at timestamptz);
      CREATE TABLE public.task_negotiations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,worker_id uuid,client_id uuid,status text NOT NULL DEFAULT 'active',started_at timestamptz DEFAULT now(),decided_at timestamptz,
        CONSTRAINT task_negotiations_status_check CHECK (status IN ('active','accepted','declined','closed')));
      CREATE UNIQUE INDEX task_negotiations_one_active_per_worker ON public.task_negotiations (task_id, worker_id) WHERE status = 'active';
      CREATE TABLE public.submissions(task_id uuid,worker_id uuid,submitted_at timestamptz DEFAULT now());
      CREATE TABLE public.dispute_resolutions(task_id uuid);
      CREATE TABLE public.revision_rounds(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,client_id uuid,worker_id uuid,request_note text,status text DEFAULT 'requested');
      CREATE TABLE public.worker_notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),worker_id uuid,task_id uuid,kind text,title text,body text,read_at timestamptz,cleared_at timestamptz,created_at timestamptz DEFAULT now(),UNIQUE(worker_id,task_id,kind));
      CREATE FUNCTION public.worker_payout_verified(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
      CREATE FUNCTION public.release_expired_locks() RETURNS integer LANGUAGE sql AS $$ SELECT 0 $$;
      CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE FUNCTION public.dispute_window() RETURNS interval LANGUAGE sql AS $$ SELECT interval '48 hours' $$;
      CREATE FUNCTION public.lock_task_to_worker_internal(_task_id uuid, _worker_id uuid) RETURNS public.tasks LANGUAGE sql AS $$
        UPDATE public.tasks SET status='locked', locked_by=_worker_id, locked_at=now(), active_negotiation_id=NULL WHERE id=_task_id RETURNING * $$;
      INSERT INTO public.user_roles VALUES ('${client}','client'),('${workerA}','worker'),('${workerB}','worker');
    `);
    for (const name of ['close_other_interest', 'start_task_negotiation', 'decide_task_negotiation', 'review_submission', 'worker_decline_task', 'review_window', 'request_revision_round'])
      await db.exec(fn(name));
    // The deployed rule skips work submitted before it existed; the test clock is not tied to that date.
    await db.exec(fn('auto_approve_overdue_submissions').replace(/timestamptz '2026-12-05 20:00:00\+00'/, "timestamptz '2000-01-01 00:00:00+00'"));
    await db.exec('CREATE TRIGGER close_other_interest AFTER UPDATE OF status ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.close_other_interest();');
  });

  it('lets two workers be interested in the same task at once, and keeps a worker from applying twice', async () => {
    const t = await openTask();
    await as(workerA); await db.query('SELECT public.start_task_negotiation($1)', [t.id]);
    await as(workerB);
    const second = await one<Neg>('SELECT * FROM public.start_task_negotiation($1)', [t.id]);
    expect(second.status).toBe('active');
    await expect(db.query('SELECT public.start_task_negotiation($1)', [t.id])).rejects.toThrow('already sent your interest');
  });

  it('accepting one worker assigns them and closes the other request; a declined worker cannot apply again', async () => {
    const t = await openTask();
    await as(workerA); const a = await one<Neg>('SELECT * FROM public.start_task_negotiation($1)', [t.id]);
    await as(workerB); const b = await one<Neg>('SELECT * FROM public.start_task_negotiation($1)', [t.id]);
    await as(client);
    const accepted = await one<Task>('SELECT * FROM public.decide_task_negotiation($1,true)', [b.id]);
    expect(accepted.status).toBe('locked');
    expect(accepted.locked_by).toBe(workerB);
    expect((await one<Neg>('SELECT * FROM public.task_negotiations WHERE id=$1', [a.id])).status).toBe('closed');

    const t2 = await openTask();
    await as(workerA); const a2 = await one<Neg>('SELECT * FROM public.start_task_negotiation($1)', [t2.id]);
    await as(workerB); await db.query('SELECT public.start_task_negotiation($1)', [t2.id]);
    await as(client); await db.query('SELECT public.decide_task_negotiation($1,false)', [a2.id]);
    expect((await task(t2.id)).status).toBe('open');
    await as(workerA);
    await expect(db.query('SELECT public.start_task_negotiation($1)', [t2.id])).rejects.toThrow('declined your interest');
  });

  it('reject needs a reason, returns the task to the worker and leaves the payment held', async () => {
    const t = await submittedTask(1);
    await as(client);
    await expect(db.query("SELECT public.review_submission($1,'reject',' ')", [t.id])).rejects.toThrow('reason for rejecting');
    const back = await one<Task>("SELECT * FROM public.review_submission($1,'reject','Wrong colours')", [t.id]);
    expect(back.status).toBe('locked');
    expect(back.locked_by).toBe(workerA);
    expect(back.revision_note).toBe('Wrong colours');
    expect(back.rejected_at).not.toBeNull();
    expect(back.paid_at).not.toBeNull();
  });

  it('approves work automatically only after 24 hours without a review, and then allows no revision or dispute', async () => {
    const fresh = await submittedTask(23);
    const stale = await submittedTask(25);
    await as(workerA);
    await db.query('SELECT public.auto_approve_overdue_submissions()');
    expect((await task(fresh.id)).status).toBe('submitted');
    const done = await task(stale.id);
    expect(done.status).toBe('approved');
    expect(done.auto_approved_at).not.toBeNull();
    await as(client);
    await expect(db.query("SELECT public.request_revision_round($1,'One more change')", [stale.id])).rejects.toThrow('no further revisions');
    await expect(db.query("SELECT public.review_submission($1,'dispute','Not happy')", [stale.id])).rejects.toThrow('no longer be disputed');
  });

  it('never lets a worker decline a task they accepted', async () => {
    const t = await openTask();
    await db.query("UPDATE public.tasks SET status='locked', locked_by=$2 WHERE id=$1", [t.id, workerA]);
    await as(workerA);
    await expect(db.query('SELECT public.worker_decline_task($1)', [t.id])).rejects.toThrow('can no longer be declined');
    expect((await task(t.id)).status).toBe('locked');
  });
});
