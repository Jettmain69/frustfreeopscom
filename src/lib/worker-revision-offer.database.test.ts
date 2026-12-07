import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const client = '00000000-0000-4000-8000-000000000001';
const worker = '00000000-0000-4000-8000-000000000002';
const other = '00000000-0000-4000-8000-000000000003';
let db: PGlite;
const as = (id: string) => db.query("SELECT set_config('app.user_id',$1,false)", [id]);
const task = async (status: string, auto = false) => (await db.query<{ id: string }>(
  `INSERT INTO public.tasks(client_id,title,status,locked_by,auto_approved_at) VALUES($1,'Logo',$2,$3,${auto ? 'now()' : 'NULL'}) RETURNING id`, [client, status, worker])).rows[0].id;
const offer = (id: string, note = 'I can tidy the spacing', url: string | null = null) => db.query<{ status: string; initiated_by: string; response_note: string }>('SELECT * FROM public.offer_revision_round($1,$2,$3)', [id, note, url]);

describe('worker-offered revision rounds (owner, 7 Dec 2026: "Yes, worker too")', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
      CREATE TABLE public.profiles(user_id uuid PRIMARY KEY, access_revoked boolean NOT NULL DEFAULT false);
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,status text,locked_by uuid,locked_at timestamptz,deadline timestamptz,lock_expires_at timestamptz,revision_note text,auto_approved_at timestamptz);
      CREATE TABLE public.revision_rounds(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid NOT NULL,client_id uuid NOT NULL,worker_id uuid NOT NULL,request_note text NOT NULL,status text NOT NULL DEFAULT 'requested',response_note text,response_url text,decision_note text,created_at timestamptz NOT NULL DEFAULT now(),responded_at timestamptz,decided_at timestamptz);
      CREATE TABLE public.worker_notifications(worker_id uuid,task_id uuid,kind text,title text,body text,read_at timestamptz,created_at timestamptz DEFAULT now(),UNIQUE(worker_id,task_id,kind));
      CREATE FUNCTION public.is_secure_link(u text) RETURNS boolean LANGUAGE sql AS $$ SELECT u ~* '^https://' $$;
    `);
    await db.exec(readFileSync('drizzle/migrations/0102_worker_revision_offer_and_revision_timer.sql', 'utf8').replace(/--> statement-breakpoint/g, ''));
  });

  it('lets the assigned worker offer a revision on approved work, waiting for the client to decide', async () => {
    const id = await task('approved');
    await as(worker);
    const { rows } = await offer(id, 'I can tidy the spacing', 'https://example.com/v2');
    expect(rows[0]).toMatchObject({ status: 'responded', initiated_by: 'worker', response_note: 'I can tidy the spacing' });
    const told = await db.query<{ worker_id: string }>("SELECT worker_id FROM public.worker_notifications WHERE task_id=$1 AND kind='revision_responded'", [id]);
    expect(told.rows.map(r => r.worker_id).sort()).toEqual([client, worker]);
  });

  it('allows only one open round at a time', async () => {
    const id = await task('approved');
    await as(worker);
    await offer(id);
    await expect(offer(id)).rejects.toThrow(/Finish the current revision round/);
  });

  it('refuses anyone but the assigned worker, work that is not approved, and automatically approved work', async () => {
    const approved = await task('approved');
    await as(other);
    await expect(offer(approved)).rejects.toThrow(/Task not found/);
    await as(client);
    await expect(offer(approved)).rejects.toThrow(/Task not found/);
    await as(worker);
    await expect(offer(await task('submitted'))).rejects.toThrow(/submitted and approved/);
    await expect(offer(await task('approved', true))).rejects.toThrow(/approved automatically/);
    await expect(offer(approved, '   ')).rejects.toThrow(/Describe the revision/);
    await expect(offer(approved, 'ok', 'http://example.com')).rejects.toThrow(/https/);
  });
});
