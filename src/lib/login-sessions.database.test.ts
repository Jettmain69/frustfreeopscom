import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const owner = "00000000-0000-4000-8000-000000000101";
const stranger = "00000000-0000-4000-8000-000000000102";
const current = "00000000-0000-4000-8000-000000000201";
const other = "00000000-0000-4000-8000-000000000202";
const foreign = "00000000-0000-4000-8000-000000000203";
const migration = readFileSync("drizzle/migrations/0130_login_session_tracker.sql", "utf8");
const guard = readFileSync("drizzle/migrations/0131_guard_unidentified_login_sessions.sql", "utf8");
let db: PGlite;

const as = async (userId: string, sessionId: string) => {
  await db.exec("RESET ROLE");
  await db.query("SELECT set_config('app.uid', $1, false), set_config('app.session_id', $2, false)", [userId, sessionId]);
  await db.exec("SET ROLE authenticated");
};

describe("login session ownership rules", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.uid', true), '')::uuid $$;
      CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT jsonb_build_object('session_id', nullif(current_setting('app.session_id', true), '')) $$;
      CREATE TABLE auth.sessions(id uuid PRIMARY KEY, user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), refreshed_at timestamp, not_after timestamptz, user_agent text);
      INSERT INTO auth.sessions(id, user_id, user_agent) VALUES
        ('${current}', '${owner}', 'Current browser'),
        ('${other}', '${owner}', 'Other browser'),
        ('${foreign}', '${stranger}', 'Someone else');
    `);
    await db.exec(migration);
    await db.exec(guard);
  }, 30000);
  afterAll(async () => { await db?.close(); });

  it("lists only the signed-in account's sessions and identifies this device", async () => {
    await as(owner, current);
    const { rows } = await db.query<{ sessions: { id: string; is_current: boolean }[] }>("SELECT public.my_login_sessions() sessions");
    expect(rows[0].sessions).toHaveLength(2);
    expect(rows[0].sessions[0]).toMatchObject({ id: current, is_current: true });
    expect(rows[0].sessions.map(session => session.id)).not.toContain(foreign);
  });

  it("never revokes another account's session", async () => {
    await as(owner, current);
    expect((await db.query<{ revoked: boolean }>("SELECT public.revoke_login_session($1) revoked", [foreign])).rows[0].revoked).toBe(false);
    await db.exec("RESET ROLE");
    expect((await db.query("SELECT 1 FROM auth.sessions WHERE id=$1", [foreign])).rows).toHaveLength(1);
  });

  it("requires the ordinary Sign out control for this device", async () => {
    await as(owner, current);
    await expect(db.query("SELECT public.revoke_login_session($1)", [current])).rejects.toThrow("Use Sign out");
  });

  it("refuses individual revocation when the login has no device identifier", async () => {
    await as(owner, "");
    await expect(db.query("SELECT public.revoke_login_session($1)", [other])).rejects.toThrow("Sign in again");
    await db.exec("RESET ROLE");
    expect((await db.query("SELECT 1 FROM auth.sessions WHERE id=$1", [other])).rows).toHaveLength(1);
  });

  it("revokes the selected other device belonging to the account", async () => {
    await as(owner, current);
    expect((await db.query<{ revoked: boolean }>("SELECT public.revoke_login_session($1) revoked", [other])).rows[0].revoked).toBe(true);
    const { rows } = await db.query<{ sessions: { id: string }[] }>("SELECT public.my_login_sessions() sessions");
    expect(rows[0].sessions.map(session => session.id)).toEqual([current]);
  });
});
