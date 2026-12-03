import { describe, expect, it } from "vitest";
import postgres from "postgres";

async function read<T>(check: (sql: postgres.Sql) => Promise<T>) {
  const sql = postgres(process.env.SUPABASE_DB_URL ?? "", { max: 1, onnotice: () => {} });
  try { return await check(sql); } finally { await sql.end(); }
}

describe.skipIf(!process.env.SUPABASE_DB_URL)("deployed terms acceptance", () => {
  it("stores one server-set acceptance time per account and keeps the first one", async () => read(async (sql) => {
    const [column] = await sql`select data_type, column_default from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='terms_accepted_at'`;
    expect(column.data_type).toBe("timestamp with time zone");
    expect(column.column_default).toBeNull();
    const [fn] = await sql`select pg_get_functiondef('public.accept_terms()'::regprocedure) as definition`;
    expect(fn.definition).toContain("coalesce(terms_accepted_at, now())");
    expect(fn.definition).toContain("WHERE user_id = (select auth.uid())");
  }));
  it("lets only signed-in members record acceptance", async () => read(async (sql) => {
    const [grants] = await sql`select has_function_privilege('anon','public.accept_terms()','execute') as anon, has_function_privilege('authenticated','public.accept_terms()','execute') as member`;
    expect(grants.anon).toBe(false);
    expect(grants.member).toBe(true);
  }));
});
