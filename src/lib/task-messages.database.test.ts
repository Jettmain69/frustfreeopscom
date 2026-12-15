import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
const c='00000000-0000-4000-8000-000000000001', w='00000000-0000-4000-8000-000000000002', other='00000000-0000-4000-8000-000000000003';
const t='00000000-0000-4000-8000-000000000010', n='00000000-0000-4000-8000-000000000020', n2='00000000-0000-4000-8000-000000000021';
let db:PGlite;
const as=async(id:string)=>{ await db.exec('RESET ROLE'); await db.query("SELECT set_config('app.user_id',$1,false)",[id]); };
const send=async(sender:string, negotiation:string|null=null)=>(await db.query<{id:string}>('INSERT INTO task_messages(task_id,sender_id,sender_name,negotiation_id) VALUES($1,$2,$3,$4) RETURNING id',[t,sender,'Participant',negotiation])).rows[0].id;
const unread=async()=>(await db.query<{unread:number}>('SELECT unread::int FROM task_message_unread()')).rows.reduce((sum,r)=>sum+r.unread,0);
describe('private task message receipts',()=>{
 beforeAll(async()=>{
  db=new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE SCHEMA realtime;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('app.user_id',true),'')::uuid$$;
  GRANT USAGE ON SCHEMA auth TO authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
  CREATE FUNCTION realtime.send(jsonb,text,text,boolean) RETURNS void LANGUAGE sql AS $$SELECT$$;
  CREATE TABLE tasks(id uuid PRIMARY KEY, client_id uuid,locked_by uuid,title text);
  INSERT INTO tasks VALUES('${t}','${c}','${w}','Message test');
  CREATE TABLE task_negotiations(id uuid PRIMARY KEY,task_id uuid,client_id uuid,worker_id uuid);
  INSERT INTO task_negotiations VALUES('${n}','${t}','${c}','${w}'),('${n2}','${t}','${c}','${other}');
  CREATE TABLE task_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,sender_id uuid,sender_name text,negotiation_id uuid,created_at timestamptz DEFAULT now());
  CREATE TABLE worker_notifications(id uuid DEFAULT gen_random_uuid(), worker_id uuid,task_id uuid,kind text,title text,body text,read_at timestamptz,created_at timestamptz DEFAULT now(),UNIQUE(worker_id,task_id,kind));
  CREATE FUNCTION can_read_task_thread(_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$SELECT EXISTS(SELECT 1 FROM public.tasks WHERE id=_id AND auth.uid() IN(client_id,locked_by))$$;
  CREATE FUNCTION can_read_negotiation(_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$SELECT EXISTS(SELECT 1 FROM public.task_negotiations WHERE id=_id AND auth.uid() IN(client_id,worker_id))$$;`);
  for(const file of ['0126_task_message_counts_and_destinations.sql','0127_avoid_repeated_message_read_alerts.sql']) await db.exec(readFileSync(new URL(`../../drizzle/migrations/${file}`,import.meta.url),'utf8'));
  await db.exec('CREATE TRIGGER notify AFTER INSERT ON task_messages FOR EACH ROW EXECUTE FUNCTION notify_task_message()');
 },30000);
 afterAll(async()=>{await db?.close();});
 it('counts every incoming message for the client, never their own outgoing messages',async()=>{
  await send(c); await send(w); await send(w); await as(c); expect(await unread()).toBe(2);
 });
 it('counts incoming messages in the other direction for the worker',async()=>{await as(w); expect(await unread()).toBe(1);});
 it('persists only fetched receipts and leaves a later arrival unread',async()=>{
  await as(c); const ids=(await db.query<{id:string}>('SELECT id FROM task_messages WHERE sender_id=$1',[w])).rows.map(r=>r.id);
  const later=await send(w); await db.query('SELECT mark_task_messages_read($1)',[ids]); expect(await unread()).toBe(1);
  await db.query('SELECT mark_task_messages_read($1)',[[later]]); expect(await unread()).toBe(0);
  await db.query('SELECT mark_task_messages_read($1)',[ids]); expect(await unread()).toBe(0);
 });
 it('opens notifications for the exact worker request and keeps other workers private',async()=>{
  await send(w,n); const privateId=await send(other,n2); await as(w);
  const rows=(await db.query<{negotiation_id:string}>('SELECT negotiation_id FROM task_message_unread()')).rows;
  expect(rows.some(r=>r.negotiation_id===n2)).toBe(false);
  await db.query('SELECT mark_task_messages_read($1)',[[privateId]]);
  expect((await db.query('SELECT * FROM task_message_reads WHERE user_id=$1 AND message_id=$2',[w,privateId])).rows).toHaveLength(0);
  expect((await db.query<{negotiation_id:string}>('SELECT negotiation_id FROM worker_notifications WHERE worker_id=$1 AND task_id=$2',[c,t])).rows[0].negotiation_id).toBe(n2);
 });
 it('clears only one worker-request chat when its messages are read',async()=>{
  await as(c); const ids=(await db.query<{id:string}>('SELECT id FROM task_messages WHERE negotiation_id=$1',[n])).rows.map(r=>r.id);
  await db.query('SELECT mark_task_messages_read($1)',[ids]);
  expect((await db.query<{negotiation_id:string}>('SELECT negotiation_id FROM task_message_unread()')).rows).toEqual([{negotiation_id:n2}]);
  expect((await db.query<{read_at:string|null}>('SELECT read_at FROM worker_notifications WHERE worker_id=$1',[c])).rows[0].read_at).toBeNull();
 });
 it('does not let another member read or write someone else’s receipts',async()=>{
  await as(other); const id=(await db.query<{id:string}>('SELECT id FROM task_messages WHERE negotiation_id IS NULL LIMIT 1')).rows[0].id;
  await db.query('SELECT mark_task_messages_read($1)',[[id]]); expect((await db.query('SELECT * FROM task_message_reads WHERE user_id=$1',[other])).rows).toHaveLength(0);
  await db.exec('SET ROLE authenticated'); expect((await db.query('SELECT * FROM task_message_reads')).rows).toHaveLength(0);
  await expect(db.query('INSERT INTO task_message_reads(user_id,message_id) VALUES($1,$2)',[c,id])).rejects.toThrow('permission denied');
 });
 it('rejects signed-out receipt writes',async()=>{await as(''); await expect(db.query('SELECT mark_task_messages_read($1)',[[]])).rejects.toThrow('Sign in first');});
});
