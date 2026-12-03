import { describe, expect, it } from "vitest";
import postgres from "postgres";

async function read<T>(check: (sql: postgres.Sql) => Promise<T>) {
  const sql = postgres(process.env.SUPABASE_DB_URL ?? "", { max: 1, onnotice: () => {} });
  try { return await check(sql); } finally { await sql.end(); }
}

describe.skipIf(!process.env.SUPABASE_DB_URL)("deployed moderation rules", () => {
  it("publishes ratings immediately with no staff approval step", async () => read(async (sql) => {
    const [row] = await sql`select public.rating_is_visible('approved', now()) as fresh, public.rating_is_visible('under_review', now()) as legacy,
      to_regprocedure('public.admin_review_rating(uuid,text)') is null as no_review, to_regprocedure('public.admin_rating_queue(integer)') is null as no_queue,
      pg_get_functiondef('public.validate_rating_record()'::regprocedure) as definition`;
    expect(row.fresh).toBe(true); expect(row.legacy).toBe(true); expect(row.no_review).toBe(true); expect(row.no_queue).toBe(true);
    expect(row.definition).toContain("NEW.status:='approved'");
  }));
  it("has no worker qualification gate", async () => read(async (sql) => {
    const [row] = await sql`select to_regprocedure('public.submit_qualification_task(uuid,text,text)') is null as no_submit,
      to_regprocedure('public.admin_review_qualification(uuid,boolean,text)') is null as no_review, to_regprocedure('public.admin_qualification_queue()') is null as no_queue,
      (select count(*)::int from public.profiles where worker_stage is distinct from 'qualified') as waiting,
      (select column_default from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='worker_stage') as stage_default`;
    expect(row).toMatchObject({ no_submit: true, no_review: true, no_queue: true, waiting: 0 });
    expect(row.stage_default).toContain("qualified");
  }));
  it("bans only through a staff-checked action that needs a reason, protects the owner and logs it", async () => read(async (sql) => {
    const [row] = await sql`select pg_get_functiondef('public.admin_ban_user(uuid,text)'::regprocedure) as ban, pg_get_functiondef('public.log_admin_change()'::regprocedure) as log,
      has_function_privilege('anon','public.admin_ban_user(uuid,text)','execute') as anon`;
    expect(row.anon).toBe(false);
    for (const rule of ["IF NOT public.is_admin()", "char_length(why) < 5", "platform_owner", "You cannot ban your own account", "banned_reason=why"]) expect(row.ban).toContain(rule);
    expect(row.log).toContain("'account_ban'");
  }));
});
