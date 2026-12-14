import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';

const client = '11111111-1111-4111-8111-111111111111';
const worker = '22222222-2222-4222-8222-222222222222';
const task = '33333333-3333-4333-8333-333333333333';
const phase = '44444444-4444-4444-8444-444444444444';
const path = `${task}/feedback/${client}/reference.pdf`;
let db: PGlite;
const review = (file: string | null = path, feedback = 'Please change the layout', verify = false) => db.query('SELECT public.review_milestone_with_file($1,$2,$3,$4,$5)', [phase, verify, feedback, file, file ? 'reference.pdf' : null]);

describe('milestone feedback attachments', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE SCHEMA storage;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
      CREATE TABLE public.tasks(id uuid PRIMARY KEY,client_id uuid,locked_by uuid,status text);
      CREATE TABLE public.blueprint_milestones(id uuid PRIMARY KEY,task_id uuid,client_id uuid,worker_id uuid,status text,revision_rounds_used int,verified_at timestamptz,sequence int,title text);
      CREATE TABLE public.milestone_submissions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),milestone_id uuid,version int);
      CREATE TABLE public.milestone_reviews(submission_id uuid,milestone_id uuid,task_id uuid,client_id uuid,worker_id uuid,decision text,feedback text,revision_round int);
      CREATE TABLE storage.objects(bucket_id text,name text,owner_id text);
      CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql AS $$ SELECT string_to_array($1,'/') $$;
      CREATE FUNCTION public.milestone_revision_limit() RETURNS int LANGUAGE sql AS $$ SELECT 2 $$;
      CREATE FUNCTION public.milestone_notify(uuid,uuid,text,text) RETURNS void LANGUAGE sql AS $$ SELECT $$;
      INSERT INTO tasks VALUES ('${task}','${client}','${worker}','locked');
      INSERT INTO blueprint_milestones VALUES ('${phase}','${task}','${client}','${worker}','submitted',0,NULL,1,'Draft');
      INSERT INTO milestone_submissions(milestone_id,version) VALUES ('${phase}',1);
      INSERT INTO storage.objects VALUES ('submission-files','${path}','${client}');`);
    await db.exec(readFileSync('drizzle/migrations/0118_milestone_feedback_file_upload.sql','utf8'));
  });
  afterAll(async () => { await db.close(); });
  beforeEach(async () => { await db.exec(`SELECT set_config('test.uid','${client}',false); UPDATE blueprint_milestones SET status='submitted',revision_rounds_used=0; DELETE FROM milestone_reviews;`); });
  it('saves the file and feedback together without changing task status', async () => {
    await review();
    expect((await db.query('SELECT attachment_path,attachment_name,feedback,decision FROM milestone_reviews')).rows).toEqual([{attachment_path:path,attachment_name:'reference.pdf',feedback:'Please change the layout',decision:'revision_requested'}]);
    expect((await db.query('SELECT status FROM tasks')).rows).toEqual([{status:'locked'}]);
  });
  it('keeps files optional and supports checking a phase with an attachment', async () => {
    await review(null);
    expect((await db.query('SELECT attachment_path FROM milestone_reviews')).rows).toEqual([{attachment_path:null}]);
    await db.exec("UPDATE blueprint_milestones SET status='submitted'; DELETE FROM milestone_reviews;");
    await review(path,'',true);
    expect((await db.query('SELECT decision,attachment_path FROM milestone_reviews')).rows).toEqual([{decision:'verified',attachment_path:path}]);
  });
  it('refuses missing files and files outside the client task folder', async () => {
    await expect(review(`${task}/feedback/${client}/missing.pdf`)).rejects.toThrow('Upload your feedback file');
    await expect(review(`${task}/feedback/${worker}/reference.pdf`)).rejects.toThrow('Upload your feedback file');
    await db.exec(`UPDATE storage.objects SET owner_id='${worker}'`);
    await expect(review()).rejects.toThrow('Upload your feedback file');
    await db.exec(`UPDATE storage.objects SET owner_id='${client}'`);
  });
  it('allows only the client to review', async () => {
    await db.exec(`SELECT set_config('test.uid','${worker}',false)`);
    await expect(review()).rejects.toThrow('Milestone not found');
    await db.exec("SELECT set_config('test.uid','',false)");
    await expect(review()).rejects.toThrow('Sign in');
  });
  it('keeps the ten-character feedback requirement and two revision rounds', async () => {
    await expect(review(path,'short')).rejects.toThrow('at least 10 characters');
    await db.exec('UPDATE blueprint_milestones SET revision_rounds_used=2');
    await expect(review()).rejects.toThrow('Both included revision rounds');
    expect((await db.query('SELECT * FROM milestone_reviews')).rows).toHaveLength(0);
  });
});
