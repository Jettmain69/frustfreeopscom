import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const owner = "00000000-0000-4000-8000-000000000101";
const otherOwner = "00000000-0000-4000-8000-000000000102";
const current = "00000000-0000-4000-8000-000000000201";
const other = "00000000-0000-4000-8000-000000000202";
let db: PGlite;
const register = async (sid: string, endpoint: string) => {
  await db.query("SELECT set_config('app.sid',$1,false)", [sid]);
  return db.query("SELECT save_push_subscription($1,$2,$3)", [endpoint, "a".repeat(87), "b".repeat(22)]);
};
const devices = async () => (await db.query<{ endpoint: string }>("SELECT * FROM active_push_subscriptions($1)", [owner])).rows.map(r => r.endpoint);

describe("push access follows login sessions", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${owner}'::uuid $$;
      CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('session_id',nullif(current_setting('app.sid',true),'')) $$;
      CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid,not_after timestamptz);
      INSERT INTO auth.sessions VALUES ('${current}','${owner}',NULL),('${other}','${owner}',NULL);
      CREATE TABLE push_subscriptions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,endpoint text UNIQUE,p256dh text,auth text,user_agent text,updated_at timestamptz DEFAULT now());
      CREATE FUNCTION is_push_endpoint(text) RETURNS boolean LANGUAGE sql AS $$ SELECT $1 LIKE 'https://fcm.googleapis.com/%' $$;
    `);
    await db.exec(readFileSync("drizzle/migrations/0132_bind_push_to_login_sessions.sql", "utf8"));
    await register(current, "https://fcm.googleapis.com/current");
    await register(other, "https://fcm.googleapis.com/other");
  }, 30000);
  afterAll(async () => { await db?.close(); });

  it("refuses unidentifiable logins and another account's session", async () => {
    await expect(register("", "https://fcm.googleapis.com/missing")).rejects.toThrow("Sign in again");
    await db.query("INSERT INTO auth.sessions VALUES ($1,$2,NULL)", ["00000000-0000-4000-8000-000000000203", otherOwner]);
    await expect(register("00000000-0000-4000-8000-000000000203", "https://fcm.googleapis.com/foreign")).rejects.toThrow("Sign in again");
  });
  it("excludes unbound legacy subscriptions", async () => {
    await db.query("INSERT INTO push_subscriptions(user_id,endpoint) VALUES ($1,'legacy')", [owner]);
    expect(await devices()).toEqual(expect.arrayContaining(["https://fcm.googleapis.com/current", "https://fcm.googleapis.com/other"]));
    expect(await devices()).not.toContain("legacy");
  });
  it("stops other-device notifications after revocation but preserves this device", async () => {
    await db.query("DELETE FROM auth.sessions WHERE id=$1", [other]);
    expect(await devices()).toEqual(["https://fcm.googleapis.com/current"]);
  });
  it("stops notifications when the remaining session expires", async () => {
    await db.query("UPDATE auth.sessions SET not_after=now()-interval '1 minute' WHERE id=$1", [current]);
    expect(await devices()).toEqual([]);
    await expect(register(current, "https://fcm.googleapis.com/current")).rejects.toThrow("Sign in again");
  });
  it("stops notifications after all-device logout", async () => {
    await db.query("UPDATE auth.sessions SET not_after=NULL WHERE id=$1", [current]);
    await db.query("DELETE FROM auth.sessions WHERE user_id=$1", [owner]);
    expect(await devices()).toEqual([]);
  });
  it("prevents members from reading delivery credentials through the service-only function", async () => {
    await db.exec("SET ROLE authenticated");
    await expect(devices()).rejects.toThrow("permission denied");
    await db.exec("RESET ROLE");
  });
});