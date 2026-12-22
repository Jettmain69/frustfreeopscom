import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { bookingPage, requiresSelection, type Project } from "./fixed-hiring";

const client = "00000000-0000-4000-8000-000000000001";
const jane = "00000000-0000-4000-8000-000000000002";
const joe = "00000000-0000-4000-8000-000000000003";
const page = "https://cal.example.org/book/team";
const dir = new URL("../../drizzle/migrations/", import.meta.url);
function migration(prefix: string) {
  const file = readdirSync(dir).find(name => name.startsWith(prefix + "_"));
  return readFileSync(new URL(file!, dir), "utf8");
}
function routine(prefix: string, name: string) {
  const sql = migration(prefix);
  const start = sql.indexOf("CREATE OR REPLACE FUNCTION public." + name + "(");
  if (start === -1) throw Error(name);
  const end = sql.slice(start).match(/\$(?:function)?\$;/)!;
  return sql.slice(start, start + end.index! + end[0].length);
}

// Use the actual payment, interest and agreement routines on an isolated schema.
const agreements = migration("0046");
const fixture = `
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT current_setting('app.uid')::uuid $$;
CREATE TABLE profiles(user_id uuid PRIMARY KEY, name text, business_name text, banned_at timestamptz, access_revoked boolean DEFAULT false, verified boolean DEFAULT true);
CREATE TABLE user_roles(user_id uuid, role text);
CREATE TABLE tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,description text,category text,
 min_price numeric,max_price numeric,price numeric,approved_price numeric,platform_fee numeric,protection_fee numeric,
 status text,deadline timestamptz,tags text[],urgent boolean,paid_at timestamptz,payment_reference text,
 created_at timestamptz DEFAULT now(),taken_down_at timestamptz,pricing_type text DEFAULT 'fixed',
 locked_by uuid, locked_at timestamptz, lock_expires_at timestamptz,active_negotiation_id uuid,premium_selected_worker_id uuid);
CREATE TABLE pending_task_posts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text DEFAULT 'Logo',
 description text DEFAULT 'SVG',category text DEFAULT 'Design',price numeric,platform_fee numeric DEFAULT 32,
 deadline timestamptz DEFAULT now()+interval '7 days',tags text[],urgent boolean DEFAULT false,status text DEFAULT 'awaiting_payment',
 task_id uuid,paid_at timestamptz,payment_reference text,blueprint jsonb,reopen_request_id uuid,quote_offer_id uuid);
CREATE TABLE task_negotiations(id uuid DEFAULT gen_random_uuid(),task_id uuid,worker_id uuid,client_id uuid,status text DEFAULT 'active');
CREATE TABLE worker_notifications(worker_id uuid,task_id uuid,kind text,title text,body text,read_at timestamptz,cleared_at timestamptz,created_at timestamptz,UNIQUE(worker_id,task_id,kind));
CREATE TABLE task_reopen_requests(id uuid); CREATE TABLE quote_offers(id uuid);
CREATE FUNCTION worker_payout_verified(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT verified FROM public.profiles WHERE user_id=$1 $$;
CREATE FUNCTION task_post_expires_at(text,boolean,timestamptz,timestamptz) RETURNS timestamptz LANGUAGE sql AS $$ SELECT $3 $$;
CREATE FUNCTION current_plan() RETURNS text LANGUAGE sql AS $$ SELECT 'pro'::text $$;
CREATE FUNCTION release_expired_locks() RETURNS integer LANGUAGE sql AS $$ SELECT 0 $$;
INSERT INTO profiles(user_id,name) VALUES('${client}','Owner'),('${jane}','Jane'),('${joe}','Joe');
INSERT INTO user_roles VALUES ('${client}','client'),('${jane}','worker'),('${joe}','worker');
${agreements.slice(agreements.indexOf("CREATE TABLE public.task_agreements ("),agreements.indexOf("GRANT SELECT ON public.task_agreements"))}
${routine("0046","create_task_agreement_internal")}
${routine("0070","is_secure_link")}
${routine("0073","respond_task_agreement")}
${routine("0088","create_paid_task_internal")}
${routine("0066","select_rated_worker")}
${routine("0093","lock_task_to_worker_internal")}
${migration("0115")}
INSERT INTO tasks(id,client_id,status,price,approved_price,deadline)
 VALUES('00000000-0000-4000-8000-000000000010','${client}','open',500,500,now()+interval '1 day');
${migration("0153")}
`;
let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(fixture);
}, 60000);
afterAll(async () => { await db.close(); });
const one = async <T = {id: string}>(sql: string, args: unknown[] = []) => (await db.query<T>(sql,args)).rows[0];
const as = (user: string) => one("SELECT set_config('app.uid',$1,false)", [user]);
const pending = async (price: number) => {
  await as(client);
  return (await one("INSERT INTO pending_task_posts(client_id,price) VALUES($1,$2) RETURNING id", [client,price])).id;
};
const fund = async (id: string, total = 432) => (await one("SELECT id FROM create_paid_task_internal($1,$2,'whop:pay_test123')",[id,total])).id;
const decide = (task: string, worker: string, action: string, ack = false, price = 400) =>
  one("SELECT fixed_decision($1,$2,$3,$4,'Ready',$5)",[task,worker,action,price,ack]);
const applyBoth = async (task: string) => {
  for (const worker of [jane,joe]) {
    await as(worker);
    await decide(task,worker,"apply");
    await expect(one("SELECT start_task_negotiation($1)",[task])).rejects.toThrow("posted price");
    await expect(one("SELECT lock_task_to_worker_internal($1,$2)",[task,worker])).rejects.toThrow("selection");
  }
};
const projects = async () => (await one<{items:Record<string,Project>}>("SELECT my_fixed_projects() items")).items;
const board = async (task: string) => (await one<{items:object}>("SELECT fixed_board(ARRAY[$1::uuid]) items",[task])).items;

it("uses pre-fee USD and leaves existing low-price interest and non-post funding alone", async () => {
  expect(requiresSelection(399.99)).toBe(false);
  expect(requiresSelection(400)).toBe(true);
  const low = await fund(await pending(399.99),431.99);
  await as(jane);
  const legacy = "00000000-0000-4000-8000-000000000010";
  expect(await board(legacy)).toEqual({});
  await one("SELECT start_task_negotiation($1)",[legacy]);
  expect(await board(low)).toEqual({});
  await one("SELECT start_task_negotiation($1)",[low]);
  for (const field of ["quote_offer_id","reopen_request_id"]) {
    const {id} = await one(`INSERT INTO pending_task_posts(client_id,price,${field}) VALUES($1,500,gen_random_uuid()) RETURNING id`,[client]);
    expect(await one("SELECT id FROM fixed_hiring WHERE post_id=$1",[id])).toBeUndefined();
  }
});

it("rejects underfunding, stale prices, ineligible workers and alternate paths; creates one pending agreement", async () => {
  const post = await pending(400);
  await expect(fund(post,400)).rejects.toThrow("less than");
  const task = await fund(post);
  await expect(decide(task,jane,"hire")).rejects.toThrow("Active application");
  await applyBoth(task);
  await decide(task,joe,"apply");
  await expect(decide(task,jane,"hire")).rejects.toThrow("owner");
  await as(client);
  expect((await projects())[task].applicants).toHaveLength(2);
  await expect(one("SELECT select_rated_worker($1,$2)",[task,joe])).rejects.toThrow("selection");
  expect(await one("SELECT premium_selected_worker_id FROM tasks WHERE id=$1",[task])).toEqual({premium_selected_worker_id:null});
  await expect(one("SELECT create_task_agreement_internal($1,$2,'standard')",[task,joe])).rejects.toThrow("selection");
  await expect(decide(task,jane,"hire",false,399)).rejects.toThrow("price");
  await one("UPDATE profiles SET verified=false WHERE user_id=$1",[jane]);
  await expect(decide(task,jane,"hire")).rejects.toThrow("verified");
  await one("UPDATE profiles SET verified=true WHERE user_id=$1",[jane]);
  const decisions = await Promise.allSettled([decide(task,jane,"hire"),decide(task,joe,"hire")]);
  expect(decisions.filter(d=>d.status==="fulfilled")).toHaveLength(1);
  await decide(task,jane,"hire");
  expect((await projects())[task].applicants.map(a=>a.status)).toEqual(["selected","not selected"]);
  expect(await one("SELECT status,locked_by FROM tasks WHERE id=$1",[task])).toEqual({status:"agreement_pending",locked_by:null});
  const {id} = await one("SELECT id FROM task_agreements WHERE task_id=$1",[task]);
  await one("SELECT respond_task_agreement($1,true)",[id]);
  await as(jane);
  await one("SELECT respond_task_agreement($1,true)",[id]);
  expect(await one("SELECT locked_by FROM tasks WHERE id=$1",[task])).toEqual({locked_by:jane});
});

it("only shares the booking page while shortlisted and requires acknowledgement at selection", async () => {
  const post = await pending(400);
  const configure = (url:string) => one("SELECT configure_fixed_call($1,true,$2)",[post,url]);
  for (const url of ["","http://example.com","https://meet.google.com/abc","https://zoom.us/j/123"]) {
    expect(bookingPage(url)).toBe(false);
    await expect(configure(url)).rejects.toThrow();
  }
  expect(bookingPage("https://calendar.google.com/calendar/u/0/appointments/schedules/abc")).toBe(true);
  expect(bookingPage(page)).toBe(true);
  await as(jane);
  await expect(configure(page)).rejects.toThrow("Editable post");
  await as(client);
  await configure(page);
  const task = await fund(post);
  await applyBoth(task);
  expect((await projects())[task].url).toBeNull();
  await as(client);
  expect((await projects())[task].url).toBe(page);
  await expect(decide(task,jane,"hire",true)).rejects.toThrow("Shortlist");
  await decide(task,jane,"shortlist");
  await expect(decide(task,jane,"hire")).rejects.toThrow("confirm");
  await as(joe);
  await db.exec("SET ROLE authenticated");
  await expect(one("SELECT booking_url FROM fixed_hiring")).rejects.toThrow("permission denied");
  await expect(one("SELECT note FROM fixed_applications")).rejects.toThrow("permission denied");
  expect((await projects())[task].applicants.map(a=>a.worker)).toEqual([joe]);
  expect((await projects())[task].url).toBeNull();
  await db.exec("RESET ROLE");
  await as(jane);
  expect((await projects())[task]).toMatchObject({open:true,url:page});
  expect(await board(task)).toEqual({[task]:{call:true,status:"shortlisted"}});
  await as(client);
  await decide(task,jane,"decline");
  await as(jane);
  expect((await projects())[task]).toMatchObject({open:true,url:null});
  await as(client);
  await decide(task,joe,"shortlist");
  await decide(task,joe,"hire",true);
  await decide(task,joe,"hire",true);
  expect(await one("SELECT selected_by,call_confirmed_at IS NOT NULL AS confirmed FROM fixed_applications WHERE task_id=$1 AND worker_id=$2",[task,joe])).toEqual({selected_by:client,confirmed:true});
  expect(await one("SELECT body FROM worker_notifications WHERE body LIKE '%cal.example.org%'")).toBeUndefined();
});


it("requires funding on direct posts and reopens after a declined agreement", async () => {
  const {id} = await one("INSERT INTO tasks(client_id,title,description,price,approved_price,status,deadline) VALUES($1,'Project','Brief',400,400,'payment_due',now()+interval '1 day') RETURNING id",[client]);
  await as(jane);
  await expect(decide(id,jane,"apply")).rejects.toThrow("funding");
  await one("UPDATE tasks SET paid_at=now(),payment_reference='whop:pay_direct',status='open' WHERE id=$1",[id]);
  await decide(id,jane,"apply");
  await as(client);
  await decide(id,jane,"shortlist");
  expect((await projects())[id].open).toBe(true);
  await decide(id,jane,"hire");
  await as(jane);
  await one("SELECT respond_task_agreement(id,false) FROM task_agreements WHERE task_id=$1",[id]);
  await as(joe);
  await decide(id,joe,"apply");
  await as(client);
  await decide(id,joe,"hire");
  expect((await projects())[id].applicants.map(a=>a.status)).toEqual(["declined","selected"]);
});

it("resurfaces the notification for a new applicant after the client clears it", async () => {
  const task = await fund(await pending(400));
  await as(jane);
  await decide(task,jane,"apply");
  await one("UPDATE worker_notifications SET cleared_at=now() WHERE task_id=$1",[task]);
  await as(joe);
  await decide(task,joe,"apply");
  expect(await one("SELECT cleared_at FROM worker_notifications WHERE task_id=$1 AND worker_id=$2",[task,client])).toEqual({cleared_at:null});
});
