import { describe, expect, it } from 'vitest';
import postgres from 'postgres';
import { marketplaceFee } from './wallet';

// Cloud's test connection is read-only: validate real fee outputs and deployed safeguards,
// without seeding balances or changing live tasks.
async function read<T>(check: (sql: postgres.Sql) => Promise<T>) {
 const sql = postgres(process.env.SUPABASE_DB_URL ?? '', { max: 1, onnotice: () => {} });
 try { return await check(sql); } finally { await sql.end(); }
}
describe.skipIf(!process.env.SUPABASE_DB_URL)('deployed wallet rules', () => {
 it.each([[1,1],[5,1],[19.99,2],[20,1.6],[50,4],[99.99,8],[100,6],[250,15],[499.99,30],[500,25],[1000,50]])('calculates each side’s fee on a $%s task as $%s', async (price, expected) => read(async sql => {
  const [result] = await sql`select public.task_marketplace_fee(${price}::numeric) as fee`;
  expect(Number(result.fee)).toBe(expected);
  expect(marketplaceFee(price)).toBe(expected);
 }));
 it('uses an approval trigger and unique task credit with net earnings', async () => read(async sql => {
  const [fn] = await sql`select pg_get_functiondef('public.credit_approved_task_wallet()'::regprocedure) as definition`;
  expect(fn.definition).toContain('net := NEW.price-worker_fee');
  expect(fn.definition).toContain('wallet_balance=wallet_balance+net');
  expect(fn.definition).toContain("net,'credit'");
  const triggers = await sql`select tgname from pg_trigger where tgrelid='public.tasks'::regclass and tgname='credit_approved_task_wallet' and tgenabled <> 'D'`;
  expect(triggers).toHaveLength(1);
  const unique = await sql`select pg_get_constraintdef(oid) as definition from pg_constraint where conrelid='public.earnings_ledger'::regclass and contype='u'`;
  expect(unique.some(r => r.definition === 'UNIQUE (task_id, type)')).toBe(true);
 }));
 it('reserves withdrawals under a profile lock and rejects overdrafts', async () => read(async sql => {
  const [fn] = await sql`select pg_get_functiondef('public.request_withdrawal(numeric)'::regprocedure) as definition`;
  expect(fn.definition).toContain('FOR UPDATE');
  expect(fn.definition).toContain('_amount > p.wallet_balance');
  expect(fn.definition).toContain('wallet_balance=wallet_balance-_amount');
  expect(fn.definition).toContain('_amount <= 0');
  expect(fn.definition).toContain('_amount <> round(_amount,2)');
 }));
 it('restricts wallet writes to checked functions', async () => read(async sql => {
  const rows = await sql`select c.relname,has_table_privilege('authenticated',c.oid,'SELECT') as can_read,has_table_privilege('authenticated',c.oid,'INSERT') as can_insert,has_table_privilege('authenticated',c.oid,'UPDATE') as can_update,has_table_privilege('authenticated',c.oid,'DELETE') as can_delete from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('earnings_ledger','payout_requests')`;
  expect(rows).toHaveLength(2);
  expect(rows.every(r => r.can_read && !r.can_insert && !r.can_update && !r.can_delete)).toBe(true);
  const profilePolicies = await sql`select cmd from pg_policies where schemaname='public' and tablename='profiles'`;
  expect(profilePolicies.map(r => r.cmd)).toEqual(['SELECT']);
  const [fn] = await sql`select pg_get_functiondef('public.admin_mark_payout_paid(uuid)'::regprocedure) as definition`;
  expect(fn.definition).toContain('public.is_admin()');
  expect(fn.definition).toContain("status IN ('pending','processing')");
  expect(fn.definition).toContain('completed_by=(select auth.uid())');
 }));
 it('includes pending and processing requests in oldest-first payout liability', async () => read(async sql => {
  const [fn] = await sql`select pg_get_functiondef('public.admin_payout_requests(integer)'::regprocedure) as definition`;
  expect(fn.definition).toContain('sum(amount)');
  expect(fn.definition).toContain("status IN ('pending','processing')");
  expect(fn.definition).toContain('ORDER BY q.requested_at,q.id');
 }));
});
