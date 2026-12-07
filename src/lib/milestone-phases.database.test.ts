import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const client = '00000000-0000-4000-8000-000000000003';
const worker = '00000000-0000-4000-8000-000000000004';
let db: PGlite;
let task: string;
let phases: string[];
const as = (id: string) => db.query("SELECT set_config('app.user_id',$1,false)", [id]);
const upload = (phase: string, url: string | null, file: string | null = null) => db.query('SELECT public.submit_milestone($1, $2, $3, $4)', [phase, '', url, file]);
const status = async () => (await db.query<{ status: string }>('SELECT status FROM public.tasks WHERE id=$1', [task])).rows[0].status;

describe('milestone phases', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
      CREATE FUNCTION public.is_secure_link(_url text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT _url ~ '^https://' $$;
      CREATE TYPE public.task_status AS ENUM ('open','locked','submitted','approved');
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,status public.task_status,locked_by uuid,lock_expires_at timestamptz,revision_note text);
      CREATE TABLE public.project_blueprints(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,status text);
      CREATE TABLE public.blueprint_milestones(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),blueprint_id uuid,task_id uuid,client_id uuid,worker_id uuid,sequence integer,title text,status text NOT NULL DEFAULT 'pending');
      CREATE TABLE public.milestone_submissions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),milestone_id uuid,task_id uuid,client_id uuid,worker_id uuid,version integer,note text NOT NULL,evidence_url text);
      CREATE TABLE public.submissions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,worker_id uuid,deliverable_text text,deliverable_url text,deliverable_file_path text,submitted_at timestamptz DEFAULT now());
      CREATE TABLE public.worker_notifications(worker_id uuid,task_id uuid,kind text,title text,body text,read_at timestamptz,cleared_at timestamptz,created_at timestamptz DEFAULT now(),UNIQUE(worker_id,task_id,kind));
      CREATE FUNCTION public.milestone_notify(_user uuid, _task uuid, _kind text, _body text) RETURNS void LANGUAGE sql AS $$
        INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES (_user,_task,_kind,'t',_body)
        ON CONFLICT (worker_id,task_id,kind) DO UPDATE SET body = EXCLUDED.body $$;
      CREATE FUNCTION public.submit_milestone(_milestone_id uuid, _note text, _url text) RETURNS public.blueprint_milestones LANGUAGE sql AS $$ SELECT NULL::public.blueprint_milestones $$;
    `);
    await db.exec(readFileSync(new URL('../../drizzle/migrations/0085_milestone_phase_uploads.sql', import.meta.url), 'utf8').replace(/--> statement-breakpoint/g, ''));
    await db.exec(readFileSync(new URL('../../drizzle/migrations/0099_phase_work_required.sql', import.meta.url), 'utf8').replace(/--> statement-breakpoint/g, ''));
    task = (await db.query<{ id: string }>("INSERT INTO public.tasks(client_id,title,status,locked_by) VALUES ($1,'Logo','locked',$2) RETURNING id", [client, worker])).rows[0].id;
    const plan = (await db.query<{ id: string }>("INSERT INTO public.project_blueprints(task_id,status) VALUES ($1,'agreed') RETURNING id", [task])).rows[0].id;
    phases = [];
    for (const n of [1, 2, 3]) phases.push((await db.query<{ id: string }>('INSERT INTO public.blueprint_milestones(blueprint_id,task_id,client_id,worker_id,sequence,title) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [plan, task, client, worker, n, `Phase ${n}`])).rows[0].id);
    await as(worker);
  });

  it('needs a link or a file, and keeps files inside the task folder', async () => {
    await expect(upload(phases[0], null)).rejects.toThrow('Add a link to your work or upload a file');
    await expect(upload(phases[0], 'http://example.com')).rejects.toThrow('https://');
    await expect(upload(phases[0], null, 'other-task/file.pdf')).rejects.toThrow('Invalid file');
  });

  it('opens phases in order and holds the plain work submission until every phase is uploaded', async () => {
    await expect(upload(phases[1], 'https://example.com/2')).rejects.toThrow('Complete the earlier phase first');
    await expect(db.query('SELECT public.submit_task_work($1, $2, $3)', [task, null, 'https://example.com/all'])).rejects.toThrow('each phase');
    await upload(phases[0], null, `${task}/draft.pdf`);
    expect((await db.query<{ evidence_file_path: string }>('SELECT evidence_file_path FROM public.milestone_submissions')).rows[0].evidence_file_path).toBe(`${task}/draft.pdf`);
    expect(await status()).toBe('locked');
  });

  it('refuses to mark a middle phase complete without a link or a file', async () => {
    await expect(upload(phases[1], null)).rejects.toThrow('Add a link to your work or upload a file to complete this phase');
    await expect(upload(phases[1], '  ')).rejects.toThrow('Add a link to your work or upload a file to complete this phase');
  });

  it('lets the worker continue to the next phase without a client review', async () => {
    await upload(phases[1], 'https://example.com/2');
    expect(await status()).toBe('locked');
    expect((await db.query('SELECT 1 FROM public.submissions')).rows).toHaveLength(0);
  });

  it('sends the whole project for client review when the final phase is uploaded', async () => {
    await upload(phases[2], 'https://example.com/final');
    expect(await status()).toBe('submitted');
    expect((await db.query<{ deliverable_url: string }>('SELECT deliverable_url FROM public.submissions WHERE task_id=$1', [task])).rows).toEqual([{ deliverable_url: 'https://example.com/final' }]);
    expect((await db.query<{ kind: string }>("SELECT kind FROM public.worker_notifications WHERE worker_id=$1 AND kind='work_submitted'", [client])).rows).toHaveLength(1);
  });
});
