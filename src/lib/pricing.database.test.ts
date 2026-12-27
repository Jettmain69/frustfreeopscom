import { describe, expect, it } from 'vitest';
import postgres from 'postgres';

async function read<T>(check: (sql: postgres.Sql) => Promise<T>) {
  const sql = postgres(process.env.SUPABASE_DB_URL ?? '', { max: 1, onnotice: () => {} });
  try { return await check(sql); } finally { await sql.end(); }
}

describe.skipIf(!process.env.SUPABASE_DB_URL)('deployed task pricing safeguards', () => {
  it('sends new standard tasks straight to payment at the client price, with no review step, and restricts resubmission to the owning client with a returned task', async () => read(async sql => {
    const [fn] = await sql`select pg_get_functiondef('public.submit_task_for_pricing(text,text,text,numeric,numeric,timestamptz,uuid)'::regprocedure) as definition`;
    expect(fn.definition).toContain("role='client'");
    expect(fn.definition).toContain("public.task_marketplace_fee(_min_price),0,'payment_due',_deadline");
    expect(fn.definition).not.toContain('pending_price_review');
    expect(fn.definition).toContain("client_id=(select auth.uid()) AND status='needs_client_revision'");
    expect(fn.definition).toContain('_min_price < 5 OR _min_price <> _max_price');
    expect(fn.definition).not.toContain('_min_price >= 400');
  }));
  it('restricts legacy pending reviews to the single fixed price set by the client', async () => read(async sql => {
    const [fn] = await sql`select pg_get_functiondef('public.admin_review_task_pricing(uuid,text,numeric,text)'::regprocedure) as definition`;
    expect(fn.definition).toContain('public.is_admin()');
    expect(fn.definition).toContain('FOR UPDATE');
    expect(fn.definition).toContain("t.status<>'pending_price_review'");
    expect(fn.definition).toContain('fixed := t.min_price');
    expect(fn.definition).toContain('fixed IS NULL OR t.max_price IS DISTINCT FROM fixed');
    expect(fn.definition).toContain("approved_price=CASE WHEN _action='approve' THEN fixed ELSE NULL END");
    expect(fn.definition).toContain("WHEN 'approve' THEN 'payment_due'");
    expect(fn.definition).toContain("price=CASE WHEN _action='approve' THEN fixed ELSE price END");
  }));
  it('requires a reason for changes or decline and records the reviewing admin', async () => read(async sql => {
    const [fn] = await sql`select pg_get_functiondef('public.admin_review_task_pricing(uuid,text,numeric,text)'::regprocedure) as definition`;
    expect(fn.definition).toContain("_action IN ('revision','decline') AND note IS NULL");
    expect(fn.definition).toContain("WHEN 'revision' THEN 'needs_client_revision'");
    expect(fn.definition).toContain("ELSE 'declined'");
    expect(fn.definition).toContain('pricing_reviewed_by=(select auth.uid()),pricing_reviewed_at=now()');
  }));
  it('blocks direct task writes and excludes unreviewed tasks from worker access', async () => read(async sql => {
    const [privileges] = await sql`select has_table_privilege('authenticated','public.tasks','INSERT') as insert, has_table_privilege('authenticated','public.tasks','UPDATE') as update`;
    expect(privileges.insert).toBe(false);
    expect(privileges.update).toBe(false);
    const [policy] = await sql`select qual from pg_policies where schemaname='public' and tablename='tasks' and cmd='SELECT'`;
    expect(policy.qual).toContain("status = 'open'");
    expect(policy.qual).not.toContain('pending_price_review');
    expect(policy.qual).not.toContain('needs_client_revision');
    expect(policy.qual).not.toContain('declined');
  }));
});