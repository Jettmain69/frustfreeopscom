import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const client = '00000000-0000-4000-8000-000000000001';
const worker = '00000000-0000-4000-8000-000000000002';
const other = '00000000-0000-4000-8000-000000000003';
let db: PGlite;
let task: string;
async function asUser(id: string) {
  await db.exec('RESET ROLE');
  await db.query("SELECT set_config('app.user_id',$1,false)", [id]);
  await db.exec('SET ROLE authenticated');
}
async function start() {
  await asUser(worker);
  return (await db.query<{ id: string; expires_at: Date; started_at: Date }>('SELECT * FROM public.start_task_negotiation($1)', [task])).rows[0];
}
async function decide(id: string, accept: boolean) {
  return (await db.query<{ status: string; locked_by: string | null; locked_at: Date | null; lock_expires_at: Date | null; active_negotiation_id: string | null }>('SELECT * FROM public.decide_task_negotiation($1,$2)', [id, accept])).rows[0];
}

describe('negotiation database enforcement', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
      GRANT USAGE ON SCHEMA auth TO authenticated;
      CREATE TYPE public.app_role AS ENUM ('client','worker');
      CREATE TYPE public.task_status AS ENUM ('open','locked','submitted','approved','disputed','resolved');
      CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,name text,whop_account_id text,whop_verification_status text,rating_avg numeric DEFAULT 0);
      CREATE TABLE public.user_roles(user_id uuid,role public.app_role);
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,description text,price numeric,status public.task_status,locked_by uuid,locked_at timestamptz,lock_expires_at timestamptz,deadline timestamptz);
      CREATE TABLE public.task_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,sender_id uuid,sender_name text,body text,contact_flagged boolean,flag_reasons text[],created_at timestamptz DEFAULT now());
      ALTER TABLE public.task_messages ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
      CREATE POLICY "Clients and workers can view eligible tasks" ON public.tasks FOR SELECT TO authenticated USING(true);
      CREATE POLICY "Participants and admins read task messages" ON public.task_messages FOR SELECT TO authenticated USING(true);
      GRANT SELECT ON public.task_messages,public.tasks,public.user_roles TO authenticated;
      CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE FUNCTION public.can_read_task_thread(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE FUNCTION public.release_expired_locks() RETURNS integer LANGUAGE sql AS $$ SELECT 0 $$;
      CREATE FUNCTION public.message_contact_flags(text) RETURNS text[] LANGUAGE sql AS $$ SELECT '{}'::text[] $$;
      CREATE FUNCTION public.preserve_audit_evidence() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Audit evidence cannot be deleted'; END $$;
      INSERT INTO public.profiles(user_id,name,whop_account_id,whop_verification_status) VALUES ('${client}','Client',NULL,'not_started'),('${worker}','Worker','sandbox-test','approved'),('${other}','Other','sandbox-other','approved');
      INSERT INTO public.user_roles VALUES ('${client}','client'),('${worker}','worker'),('${other}','worker');
    `);
    await db.exec(readFileSync(new URL('../../drizzle/migrations/0022_task_negotiation_workflow.sql', import.meta.url), 'utf8'));
    await db.exec(readFileSync(new URL('../../drizzle/migrations/0023_premium_membership_access.sql', import.meta.url), 'utf8'));
    await db.exec(readFileSync(new URL('../../drizzle/migrations/0117_interest_chat_never_expires.sql', import.meta.url), 'utf8'));
  }, 30000);
  beforeEach(async () => {
    await db.exec('RESET ROLE');
    task = (await db.query<{ id: string }>("INSERT INTO public.tasks(client_id,title,description,price,status,deadline) VALUES($1,'Test task','Complete the scope',20,'open',now()+interval '7 days') RETURNING id",[client])).rows[0].id;
  });
  afterAll(async () => { await db?.close(); });
  it('starts exactly five minutes without assigning or starting the work timer', async () => {
    const n = await start();
    expect(n.expires_at.getTime()-n.started_at.getTime()).toBe(300000);
    const t = (await db.query<{ status: string; locked_by: string | null; locked_at: string | null; active_negotiation_id: string }>('SELECT * FROM public.tasks WHERE id=$1',[task])).rows[0];
    expect(t.status).toBe('open'); expect(t.locked_by).toBeNull(); expect(t.locked_at).toBeNull(); expect(t.active_negotiation_id).toBe(n.id);
  });
  it('rejects a second worker while one negotiation is active and blocks direct locks', async () => {
    await start(); await asUser(other);
    await expect(db.query('SELECT public.start_task_negotiation($1)',[task])).rejects.toThrow('already in negotiation');
    await expect(db.query('SELECT public.lock_task($1)',[task])).rejects.toThrow('premium membership required');
  });
  it('allows only the client to accept early and starts a 24-hour lock at acceptance', async () => {
    const n = await start();
    await expect(decide(n.id,true)).rejects.toThrow('Only the task client');
    await asUser(client); const t = await decide(n.id,true);
    expect(t.status).toBe('locked'); expect(t.locked_by).toBe(worker); expect(t.active_negotiation_id).toBeNull();
    expect(t.lock_expires_at?.getTime() - (t.locked_at?.getTime() ?? 0)).toBe(86400000);
    await expect(decide(n.id,true)).rejects.toThrow('no longer active');
  });
  it('closes declined threads, hides their messages from a different worker, and reopens interest', async () => {
    const n = await start();
    await db.query('SELECT public.send_negotiation_message($1,$2)',[n.id,'Private scope question']);
    await asUser(client); const t = await decide(n.id,false);
    expect(t.status).toBe('open'); expect(t.locked_by).toBeNull(); expect(t.active_negotiation_id).toBeNull();
    await expect(db.query('SELECT public.send_negotiation_message($1,$2)',[n.id,'Late message'])).rejects.toThrow('closed');
    await asUser(other);
    expect((await db.query('SELECT * FROM public.task_messages WHERE task_id=$1',[task])).rows).toHaveLength(0);
    const replacement = (await db.query<{ id: string }>('SELECT * FROM public.start_task_negotiation($1)',[task])).rows[0];
    expect(replacement.id).not.toBe(n.id);
    await asUser(worker);
    expect((await db.query('SELECT * FROM public.task_messages WHERE negotiation_id=$1',[n.id])).rows).toHaveLength(1);
  });
  it('keeps the interest chat open for both sides after the old five-minute mark, until the client decides', async () => {
    const n = await start();
    await db.exec('RESET ROLE'); await db.query("UPDATE public.task_negotiations SET expires_at=now()-interval '1 hour' WHERE id=$1",[n.id]);
    await asUser(worker); await db.query('SELECT public.send_negotiation_message($1,$2)',[n.id,'Still interested']);
    await asUser(client); await db.query('SELECT public.send_negotiation_message($1,$2)',[n.id,'Thanks, reviewing']);
    await asUser(other);
    await expect(db.query('SELECT public.send_negotiation_message($1,$2)',[n.id,'Let me in'])).rejects.toThrow('Only negotiation participants');
    await asUser(client); await decide(n.id,true);
    await asUser(worker); await db.query('SELECT public.send_task_message($1,$2)',[task,'Started work']);
    const sent = (await db.query<{ negotiation_id: string; sender_id: string }>('SELECT * FROM public.task_messages WHERE task_id=$1 ORDER BY created_at',[task])).rows;
    expect(sent.map(m => m.sender_id)).toEqual([worker, client, worker]);
    expect(sent.every(m => m.negotiation_id === n.id)).toBe(true);
  });
  it('closes the interest chat once the client declines the worker', async () => {
    const n = await start();
    await asUser(client); await decide(n.id,false);
    await expect(db.query('SELECT public.send_negotiation_message($1,$2)',[n.id,'Hello?'])).rejects.toThrow('conversation is closed');
  });
  it('requires verified payouts before interest and keeps negotiation audit records', async () => {
    await db.exec('RESET ROLE'); await db.query("UPDATE public.profiles SET whop_verification_status='pending' WHERE user_id=$1",[worker]);
    await asUser(worker);
    await expect(db.query('SELECT public.start_task_negotiation($1)',[task])).rejects.toThrow('Complete payout verification');
    await db.exec('RESET ROLE'); await db.query("UPDATE public.profiles SET whop_verification_status='approved' WHERE user_id=$1",[worker]);
    const n=await start(); await db.exec('RESET ROLE');
    await expect(db.query('DELETE FROM public.task_negotiations WHERE id=$1',[n.id])).rejects.toThrow('cannot be deleted');
  });
  it('classifies projects from $700 and hides them from non-members', async () => {
    await db.query('UPDATE public.tasks SET price=700 WHERE id=$1',[task]);
    await asUser(worker);
    expect((await db.query('SELECT * FROM public.tasks WHERE id=$1',[task])).rows).toHaveLength(0);
    await expect(db.query('SELECT public.start_task_negotiation($1)',[task])).rejects.toThrow('Premium projects');
    await db.exec('RESET ROLE');
    await db.query('INSERT INTO public.premium_memberships(user_id,active) VALUES($1,true) ON CONFLICT(user_id) DO UPDATE SET active=true',[worker]);
    await asUser(worker);
    expect((await db.query<{ is_premium: boolean }>('SELECT * FROM public.tasks WHERE id=$1',[task])).rows[0].is_premium).toBe(true);
  });
  it('keeps premium acceptance closed until the high-rating cutoff is specified', async () => {
    await db.query('UPDATE public.tasks SET price=700 WHERE id=$1',[task]);
    await db.query('UPDATE public.premium_settings SET minimum_worker_rating=NULL');
    await db.query('INSERT INTO public.premium_memberships(user_id,active) VALUES($1,true) ON CONFLICT(user_id) DO UPDATE SET active=true',[worker]);
    await asUser(worker);
    await expect(db.query('SELECT public.lock_task($1)',[task])).rejects.toThrow('not been configured');
    await expect(db.query('SELECT public.admin_set_premium_membership($1,true)',[other])).rejects.toThrow('Admins only');
  });
  it('requires premium membership on both sides and a qualifying worker before locking', async () => {
    await db.query('UPDATE public.tasks SET price=700 WHERE id=$1',[task]);
    await db.query('UPDATE public.premium_settings SET minimum_worker_rating=4.5');
    await db.query('UPDATE public.profiles SET rating_avg=4.4 WHERE user_id=$1',[worker]);
    await asUser(worker);
    await expect(db.query('SELECT public.lock_task($1)',[task])).rejects.toThrow('minimum worker rating');
    await db.exec('RESET ROLE'); await db.query('UPDATE public.profiles SET rating_avg=4.5 WHERE user_id=$1',[worker]);
    await asUser(worker);
    await expect(db.query('SELECT public.lock_task($1)',[task])).rejects.toThrow('client must have active');
    await db.exec('RESET ROLE'); await db.query('INSERT INTO public.premium_memberships(user_id,active) VALUES($1,true)',[client]);
    await asUser(worker);
    const t=(await db.query<{ status: string; locked_by: string }>('SELECT * FROM public.lock_task($1)',[task])).rows[0];
    expect(t.status).toBe('locked'); expect(t.locked_by).toBe(worker);
  });
});
