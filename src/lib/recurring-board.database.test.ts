import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";

const db = new PGlite();
const viewer = "00000000-0000-4000-8000-000000000001";
const owner = "00000000-0000-4000-8000-000000000002";
const migration = readFileSync(
  new URL("../../drizzle/migrations/0155_recurring_board.sql", import.meta.url),
  "utf8",
);
const account = readFileSync(
  new URL("../../drizzle/migrations/0156_account_settings.sql", import.meta.url),
  "utf8",
);
beforeAll(async () => {
  await db.exec(`
 CREATE ROLE authenticated; CREATE ROLE anon; CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${viewer}'::uuid $$;
 CREATE FUNCTION active_role(uuid) RETURNS text LANGUAGE sql AS $$ SELECT 'worker' $$;
 CREATE FUNCTION task_is_urgent(boolean,timestamptz,timestamptz) RETURNS boolean LANGUAGE sql AS $$ SELECT $1 $$;
 CREATE FUNCTION task_post_expires_at(text,boolean,timestamptz,timestamptz) RETURNS timestamptz LANGUAGE sql AS $$ SELECT $3 $$;
 CREATE TABLE tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), client_id uuid DEFAULT '${owner}',status text DEFAULT 'open',preferred_worker_id uuid,
 title text,description text,category text,tags text[],approved_price numeric,price numeric,deadline timestamptz DEFAULT now()+interval '1 day',
 created_at timestamptz DEFAULT now(),paid_at timestamptz DEFAULT now(),pricing_type text DEFAULT 'fixed',hourly_rate numeric,max_hours numeric,urgent boolean DEFAULT true);
 CREATE TABLE profiles(user_id uuid,name text,avatar_url text,last_seen_at timestamptz);
 CREATE TABLE project_blueprints(task_id uuid,status text);
 CREATE TABLE task_negotiations(task_id uuid,worker_id uuid,status text);
 CREATE TABLE fixed_applications(task_id uuid,worker_id uuid);
 CREATE TABLE hidden_tasks(task_id uuid,worker_id uuid);
 CREATE TABLE recurring_task_schedules(id uuid DEFAULT gen_random_uuid(),client_id uuid DEFAULT '${owner}',status text DEFAULT 'active',frequency text DEFAULT 'weekly',timezone text DEFAULT 'UTC',end_local timestamp,interval_days integer);
 CREATE TABLE client_task_drafts(id uuid DEFAULT gen_random_uuid(),task_id uuid,schedule_id uuid,status text,occurrence_index integer,client_id uuid DEFAULT '${owner}',created_at timestamptz DEFAULT now());
 INSERT INTO recurring_task_schedules DEFAULT VALUES;
 INSERT INTO tasks(title) VALUES ('Recurring'),('Later'),('Urgent one-off');
 INSERT INTO tasks(title,urgent) VALUES ('Standard',false);
 INSERT INTO client_task_drafts(task_id,schedule_id,status,occurrence_index)
 SELECT t.id,s.id,'published',CASE WHEN t.title='Later' THEN 1 ELSE 0 END FROM tasks t CROSS JOIN recurring_task_schedules s WHERE title IN ('Recurring','Later');
 CREATE TABLE member_settings(user_id uuid,paused_at timestamptz,email_alerts boolean,projects boolean,payments boolean,messages boolean);
 INSERT INTO member_settings VALUES('${viewer}',null,false,true,false,false);
 `);
  await db.exec(
    migration.slice(
      migration.indexOf("-- Apply the same"),
      migration.indexOf("CREATE OR REPLACE FUNCTION public.task_is_public"),
    ),
  );
  await db.exec(
    account.slice(
      account.indexOf("CREATE FUNCTION public.member_alert_allowed"),
      account.indexOf("CREATE FUNCTION public.filter_member_alert"),
    ),
  );
}, 30000);
afterAll(() => db.close());
async function home() {
  const result = await db.query<{ title: string; recurrence: string }>(
    "SELECT item->>'title' title,item->>'recurrence' recurrence FROM jsonb_array_elements(open_task_board(false)) item ORDER BY 1",
  );
  return result.rows;
}
it("includes the earliest published recurring opportunity once while leaving one-off routing alone", async () => {
  expect(await home()).toEqual([
    { title: "Recurring", recurrence: "Weekly · UTC" },
    { title: "Standard", recurrence: null },
  ]);
});
it.each([
  "UPDATE client_task_drafts SET status='draft'",
  "UPDATE recurring_task_schedules SET status='cancelled'",
  "UPDATE recurring_task_schedules SET status='paused'",
  "UPDATE recurring_task_schedules SET end_local=now()-interval '1 day'",
  "UPDATE tasks SET preferred_worker_id=client_id",
  "UPDATE tasks SET paid_at=null",
])("keeps unavailable recurring work off Home — %s", async (change) => {
  await db.exec("BEGIN");
  try {
    await db.exec(change);
    expect((await home()).map((t) => t.title)).toEqual(["Standard"]);
  } finally {
    await db.exec("ROLLBACK");
  }
});
it("keeps delivery channel and event preferences independent", async () => {
  const res = await db.query(
    "SELECT member_alert_allowed(auth.uid(),'task','project_opened',false) AS app,member_alert_allowed(auth.uid(),'task','project_opened',true) AS mail,member_alert_allowed(auth.uid(),'task','withdrawal_update',false) AS wallet,member_alert_allowed(auth.uid(),'direct',null,false) AS chat",
  );
  expect(res.rows[0]).toEqual({ app: true, mail: false, wallet: false, chat: false });
});
