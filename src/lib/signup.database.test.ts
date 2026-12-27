import { describe, expect, it } from "vitest";
import postgres from "postgres";

async function read<T>(check: (sql: postgres.Sql) => Promise<T>) {
  const sql = postgres(process.env.SUPABASE_DB_URL ?? "", { max: 1, onnotice: () => {} });
  try { return await check(sql); } finally { await sql.end(); }
}

describe.skipIf(!process.env.SUPABASE_DB_URL)("deployed signup consent", () => {
  it("stores boolean acceptance and a timezone-aware timestamp without backfilling consent", async () => read(async (sql) => {
    const columns = await sql`select column_name, data_type, column_default from information_schema.columns where table_schema='public' and table_name='profiles' and column_name in ('agreed_to_terms','agreed_at') order by column_name`;
    expect(columns).toHaveLength(2);
    expect(columns[0].column_name).toBe("agreed_at");
    expect(columns[0].data_type).toBe("timestamp with time zone");
    expect(columns[0].column_default).toBeNull();
    expect(columns[1].column_name).toBe("agreed_to_terms");
    expect(columns[1].data_type).toBe("boolean");
    expect(columns[1].column_default).toBe("false");
  }));
  it("requires explicit consent in the signup trigger and uses a server acceptance time", async () => read(async (sql) => {
    const [fn] = await sql`select pg_get_functiondef('public.create_account_profile_and_role()'::regprocedure) as definition`;
    expect(fn.definition).toContain("NEW.raw_user_meta_data -> 'agreed_to_terms' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION");
    expect(fn.definition).toContain("country, state, agreed_to_terms, agreed_at)");
    expect(fn.definition).toContain("selected_country, selected_state, true, statement_timestamp()");
    const triggers = await sql`select tgname from pg_trigger where tgfoid='public.create_account_profile_and_role()'::regprocedure and tgenabled <> 'D'`;
    expect(triggers).toHaveLength(1);
  }));
});