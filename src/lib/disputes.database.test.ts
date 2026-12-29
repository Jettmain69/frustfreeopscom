import { it, expect } from 'vitest';
import postgres from 'postgres';

// Read-only checks run when a live test connection is available; no audit fixtures are persisted.
it.skipIf(!process.env.SUPABASE_DB_URL)('keeps audit evidence protected and resolution rules server-enforced', async () => {
  const sql = postgres(process.env.SUPABASE_DB_URL ?? '', { max: 1, onnotice: () => {} });
  try {
    const [resolver] = await sql`select pg_get_functiondef(p.oid) as definition,p.prosecdef as privileged from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='admin_resolve_dispute'`;
    expect(resolver.privileged).toBe(true);
    expect(resolver.definition).toContain("public.team_can('disputes')");
    expect(resolver.definition).toContain('FOR UPDATE');
    expect(resolver.definition).toContain('w+c <> t.price');
    expect(resolver.definition).toContain("status='resolved'");
    expect(resolver.definition).toContain('(select auth.uid())');
    expect(resolver.definition).toContain('public.dispute_resolutions');
    const [chat] = await sql`select pg_get_functiondef(p.oid) as definition from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='send_task_message'`;
    expect(chat.definition).toContain('t.client_id');
    expect(chat.definition).toContain('t.locked_by');
    expect(chat.definition).toContain("('locked','submitted','approved','disputed','resolved')");
    const guards = await sql`select c.relname,t.tgname from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and not t.tgisinternal and t.tgname like 'preserve_%'`;
    for (const table of ['tasks','task_messages','submissions','ratings','task_events','task_assignments','dispute_resolutions']) {
      expect(guards.filter(g => g.relname === table)).toHaveLength(2);
    }
    const permissions = await sql`select c.relname,has_table_privilege('authenticated',c.oid,'SELECT') as can_read,has_table_privilege('authenticated',c.oid,'INSERT') as can_insert,has_table_privilege('authenticated',c.oid,'UPDATE') as can_update,has_table_privilege('authenticated',c.oid,'DELETE') as can_delete from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('task_messages','task_events','task_assignments','dispute_resolutions')`;
    expect(permissions).toHaveLength(4);
    expect(permissions.every(p => p.can_read && !p.can_insert && !p.can_update && !p.can_delete)).toBe(true);
    const [detail] = await sql`select pg_get_functiondef(p.oid) as definition from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='admin_task_detail'`;
    expect(detail.definition).toContain('ORDER BY m.created_at,m.id');
    const [states] = await sql`select array_agg(enumlabel order by enumsortorder) as statuses from pg_enum join pg_type on pg_type.oid=enumtypid where typname='task_status'`;
    expect(states.statuses).toEqual(['open','locked','submitted','approved','disputed','resolved','pending_price_review','needs_client_revision','declined','payment_due','taken_down','scheduling_open','agreement_pending','cancelled','price_finalized','cancelled_fee_charged', 'assignment_ended']);
  } finally { await sql.end(); }
}, 30000);
