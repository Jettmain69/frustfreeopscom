import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const migration = readFileSync('drizzle/migrations/0097_hourly_tasks_timer_and_end_charge.sql', 'utf8');
const between = (from: string, to: string) => migration.slice(migration.indexOf(from), migration.indexOf(to));
const client = '11111111-1111-1111-1111-111111111111', worker = '22222222-2222-2222-2222-222222222222';
let db: PGlite;
const as = (uid: string) => db.query(`SELECT set_config('test.uid', $1, false)`, [uid]);
type Row = { id: string; status: string; price: string; platform_fee: string; hours_worked: string | null; paid_at: string | null; hourly_charge_status: string | null };
const task = async (id: string) => (await db.query<Row>('SELECT * FROM public.tasks WHERE id=$1', [id])).rows[0];
/** An hourly task at $20/hr, maximum 10 hours, locked to the worker with a running timer. */
const lockedTask = async () => {
  const { rows: [t] } = await db.query<{ id: string }>(`INSERT INTO public.tasks(client_id,locked_by,status,pricing_type,hourly_rate,max_hours,price) VALUES($1,$2,'locked','hourly',20,10,200) RETURNING id`, [client, worker]);
  await db.query('INSERT INTO public.task_time_entries(task_id,worker_id) VALUES($1,$2)', [t.id, worker]);
  return t.id;
};

describe('hourly tasks: hours, approval and payment', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid', true),'')::uuid $$;
      CREATE TYPE public.task_status AS ENUM ('open','locked','submitted','approved','disputed');
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), client_id uuid, locked_by uuid, status public.task_status, pricing_type text NOT NULL DEFAULT 'fixed',
        hourly_rate numeric, max_hours numeric, hours_worked numeric, hours_approved_at timestamptz, hourly_charge_status text, price numeric, approved_price numeric, min_price numeric, max_price numeric,
        platform_fee numeric, paid_at timestamptz, payment_reference text, dispute_deadline timestamptz, revision_note text);
      CREATE TABLE public.task_time_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), task_id uuid, worker_id uuid, started_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz);
      CREATE FUNCTION public.task_marketplace_fee(_price numeric) RETURNS numeric LANGUAGE sql AS $$ SELECT round(_price*0.06,2) $$;
      CREATE FUNCTION public.dispute_window() RETURNS interval LANGUAGE sql AS $$ SELECT interval '48 hours' $$;`);
    await db.exec(between('CREATE FUNCTION public.report_task_hours', '-- Backend only: claim the charge'));
    await db.exec(readFileSync('drizzle/migrations/0098_hourly_hours_limit_message.sql', 'utf8'));
    await db.exec(between('CREATE FUNCTION public.fail_hourly_charge_internal', 'REVOKE EXECUTE ON FUNCTION public.post_hourly_task'));
  });

  it('refuses hours above the client\'s maximum and a submission without hours', async () => {
    const id = await lockedTask();
    await as(worker);
    await expect(db.query('SELECT public.report_task_hours($1, 10.5)', [id])).rejects.toThrow('maximum of 10 hours');
    await expect(db.query(`UPDATE public.tasks SET status='submitted' WHERE id=$1`, [id])).rejects.toThrow('Enter the hours you worked');
    await as(client);
    await expect(db.query('SELECT public.report_task_hours($1, 2)', [id])).rejects.toThrow('not an hourly task in progress with you');
  });

  it('stops the timer on submission, prices the approved hours and completes only once paid', async () => {
    const id = await lockedTask();
    await as(worker);
    await db.query('SELECT public.report_task_hours($1, 7.5)', [id]);
    await db.query(`UPDATE public.tasks SET status='submitted' WHERE id=$1`, [id]);
    expect((await db.query('SELECT 1 FROM public.task_time_entries WHERE task_id=$1 AND ended_at IS NULL', [id])).rows).toHaveLength(0);
    // Only the task's client can approve the hours.
    await expect(db.query('SELECT public.approve_hourly_hours($1)', [id])).rejects.toThrow('not awaiting your review');
    await as(client);
    // Approval without a confirmed payment is refused on every path.
    await expect(db.query(`UPDATE public.tasks SET status='approved' WHERE id=$1`, [id])).rejects.toThrow('once the payment for them is confirmed');
    await db.query('SELECT public.approve_hourly_hours($1)', [id]);
    let t = await task(id);
    expect([Number(t.price), Number(t.platform_fee), t.status, t.hourly_charge_status]).toEqual([150, 9, 'submitted', 'pending']);
    // Approved hours cannot be sent back for changes while the payment is collected.
    await expect(db.query(`UPDATE public.tasks SET status='locked' WHERE id=$1`, [id])).rejects.toThrow('already approved');
    await expect(db.query(`SELECT public.settle_hourly_task_internal($1, 150, 'whop:pay_abc')`, [id])).rejects.toThrow('less than the amount owed');
    await db.query(`SELECT public.settle_hourly_task_internal($1, 159, 'whop:pay_abc')`, [id]);
    t = await task(id);
    expect([t.status, t.hourly_charge_status, t.paid_at !== null]).toEqual(['approved', 'paid', true]);
    // A repeated confirmation changes nothing.
    await db.query(`SELECT public.settle_hourly_task_internal($1, 159, 'whop:pay_other')`, [id]);
    expect((await db.query<{ payment_reference: string }>('SELECT payment_reference FROM public.tasks WHERE id=$1', [id])).rows[0].payment_reference).toBe('whop:pay_abc');
  });

  it('a failed card charge credits nobody: the task stays unapproved and unpaid until a later payment is confirmed', async () => {
    const id = await lockedTask();
    await as(worker);
    await db.query('SELECT public.report_task_hours($1, 5)', [id]);
    await db.query(`UPDATE public.tasks SET status='submitted' WHERE id=$1`, [id]);
    await as(client);
    await db.query('SELECT public.approve_hourly_hours($1)', [id]);
    await db.query('SELECT public.fail_hourly_charge_internal($1)', [id]);
    let t = await task(id);
    expect([t.status, t.hourly_charge_status, t.paid_at]).toEqual(['submitted', 'failed', null]);
    await expect(db.query(`UPDATE public.tasks SET status='approved' WHERE id=$1`, [id])).rejects.toThrow('once the payment for them is confirmed');
    // A repeated failure notice changes nothing, and the client paying afterwards still completes the task.
    await db.query('SELECT public.fail_hourly_charge_internal($1)', [id]);
    await db.query(`SELECT public.settle_hourly_task_internal($1, 106, 'whop:pay_retry')`, [id]);
    t = await task(id);
    expect([t.status, t.hourly_charge_status, t.paid_at !== null]).toEqual(['approved', 'paid', true]);
  });

  it('leaves fixed-price tasks alone', async () => {
    const { rows: [t] } = await db.query<{ id: string }>(`INSERT INTO public.tasks(client_id,locked_by,status,price) VALUES($1,$2,'submitted',50) RETURNING id`, [client, worker]);
    await db.query(`UPDATE public.tasks SET status='approved' WHERE id=$1`, [t.id]);
    expect((await task(t.id)).status).toBe('approved');
  });
});
