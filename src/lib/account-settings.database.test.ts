import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
const client='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',worker='00000000-0000-4000-8000-000000000003',worker2='00000000-0000-4000-8000-000000000004';
const sid='10000000-0000-4000-8000-000000000001';
let db:PGlite;
type SettingsTestResult={personal:{name:string};notifications:{channels:Record<string,boolean>;categories:Record<string,boolean>};addresses:{id:string;is_primary:boolean}[];account:{name:string;deactivated_at:string|null;deletion_request:{status:string}};verified:boolean};
const as=async(uid=client,jwt:Record<string,unknown>={})=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('app.uid',$1,false),set_config('app.jwt',$2,false)",[uid,JSON.stringify({session_id:sid,aal:'aal1',...jwt})]);};
const call=async(action:string,payload:Record<string,unknown>={})=>(await db.query<{v:SettingsTestResult}>('SELECT public.account_settings($1,$2) v',[action,payload])).rows[0].v;
const source=(file:string)=>readFileSync(new URL(`../../drizzle/migrations/${file}`,import.meta.url),'utf8');
describe('Account Settings database and access rules',()=>{
 beforeAll(async()=>{
  db=new PGlite();await db.exec(readFileSync(new URL('../test/account/fixture.sql',import.meta.url),'utf8'));
  await db.exec(source('0155_account_settings_and_recurring.sql'));
  await db.exec(source('0156_account_access_and_recurring.sql'));
  const roleSql=source('0157_account_role_and_publication.sql');
  await db.exec(roleSql.slice(0,roleSql.indexOf('-- Deactivated accounts')));
  const checks=source('0158_account_final_checks.sql');
  await db.exec(checks.slice(0,checks.indexOf('-- This is a supported')));
  await db.exec(source('0159_account_canonical_functions.sql'));
  await db.exec(source('0161_public_visitors_pass_request_check.sql'));
  await db.query(`INSERT INTO profiles(user_id,name,plan,country,state) VALUES($1,'Asha Rao','pro','IN','Karnataka'),($2,'Ben Lee','free','GB','England'),($3,'Worker One','free','IN','Karnataka'),($4,'Worker Two','free','GB','England')`,[client,other,worker,worker2]);
  await db.query(`INSERT INTO auth.users(id,email,encrypted_password) VALUES($1,'asha@example.org','hash'),($2,'ben@example.org','hash'),($3,'worker1@example.org','hash'),($4,'worker2@example.org','hash')`,[client,other,worker,worker2]);
  await db.query(`INSERT INTO user_roles(user_id,role,created_at) VALUES($1,'client',now()),($2,'client',now()),($3,'worker',now()),($4,'worker',now());`,[client,other,worker,worker2]);
  await db.query(`INSERT INTO auth.sessions(id,user_id,user_agent) VALUES($1,$2,'Test browser')`,[sid,client]);await as();
 },30000);
 afterAll(async()=>{await db?.close();});
 it('loads real six-section data and saves a name without taking a caller-supplied owner',async()=>{
  await as();let s=await call('get');expect(Object.keys(s)).toEqual(['account','billing','privacy','personal','security','addresses','notifications']);
  s=await call('save_name',{first_name:'Asha',last_name:'Sharma',user_id:other});expect(s.personal.name).toBe('Asha Sharma');
  expect((await db.query<{name:string}>('SELECT name FROM profiles WHERE user_id=$1',[other])).rows[0].name).toBe('Ben Lee');
  await expect(call('save_name',{first_name:'',last_name:'Rao'})).rejects.toThrow('first name');
 });
 it('persists notification switches, suppresses optional delivery and keeps essential notices',async()=>{
  await as();const s=await call('get');s.notifications.channels.email=false;s.notifications.channels.in_app=false;s.notifications.categories.project_applications=false;
  await call('save_notifications',s.notifications);expect((await call('get')).notifications.channels.email).toBe(false);
  expect((await db.query<{v:boolean}>("SELECT notification_allowed($1,'email','worker_interested') v",[client])).rows[0].v).toBe(false);
  expect((await db.query<{v:boolean}>("SELECT notification_allowed($1,'email','dispute_opened') v",[client])).rows[0].v).toBe(true);
  await db.query("INSERT INTO worker_notifications(worker_id,kind,body) VALUES($1,'worker_interested','Someone applied'),($1,'dispute_opened','Dispute')",[client]);
  const rows=(await db.query<{kind:string,in_app:boolean}>('SELECT kind,in_app FROM worker_notifications ORDER BY kind')).rows;
  expect(rows).toEqual([{kind:'dispute_opened',in_app:true},{kind:'worker_interested',in_app:false}]);
 });
 it('keeps addresses private, validates ownership and maintains one primary address',async()=>{
  await as();let s=await call('save_address',{kind:'residential',line1:'23 Hill Street',city:'Bristol',country:'GB'});const id=s.addresses[0].id;
  s=await call('save_address',{kind:'business',line1:'24 Hill Street',city:'Bristol',country:'GB',is_primary:true});expect(s.addresses.filter(a=>a.is_primary)).toHaveLength(1);
  await as(other);await expect(call('set_primary_address',{id})).rejects.toThrow('Address not found');
  await db.exec('SET ROLE authenticated');expect((await db.query('SELECT * FROM account_addresses')).rows).toHaveLength(0);await as();
 });
 it('restricted profiles are hidden unless the two members share a project',async()=>{
  await as(worker);await call('save_privacy',{profile_visibility:'restricted',show_online_status:false,show_work_history:false,usage_analytics:false});
  await as();expect((await db.query<{v:boolean}>('SELECT can_view_profile($1) v',[worker])).rows[0].v).toBe(false);
  const t=(await db.query<{id:string}>('INSERT INTO tasks(client_id,locked_by,status) VALUES($1,$2,$3) RETURNING id',[client,worker,'locked'])).rows[0].id;
  expect((await db.query<{v:boolean}>('SELECT can_view_profile($1) v',[worker])).rows[0].v).toBe(true);
  await db.query('UPDATE tasks SET status=$1 WHERE id=$2',['approved',t]);
 });
 it('blocking hides discovery and rejects new contact while keeping shared projects',async()=>{
  await as();await call('block',{user_id:worker2});expect((await db.query<{v:boolean}>('SELECT profile_discoverable($1) v',[worker2])).rows[0].v).toBe(false);
  const t=(await db.query<{id:string}>('INSERT INTO tasks(client_id,status) VALUES($1,$2) RETURNING id',[client,'open'])).rows[0].id;
  await expect(db.query('INSERT INTO task_negotiations(task_id,worker_id,status) VALUES($1,$2,$3)',[t,worker2,'active'])).rejects.toThrow('cannot contact');
  await call('unblock',{user_id:worker2});expect((await db.query<{v:boolean}>('SELECT profile_discoverable($1) v',[worker2])).rows[0].v).toBe(true);
  await db.query('DELETE FROM tasks WHERE id=$1',[t]);
 });
 it('a removed session and an aal1 token with a verified factor lose protected access',async()=>{
  await as();expect((await db.query<{v:boolean}>('SELECT session_is_active() v')).rows[0].v).toBe(true);
  await db.query('DELETE FROM auth.sessions WHERE id=$1',[sid]);await expect(db.query('SELECT assert_workspace_access()')).rejects.toThrow('session has ended');
  await db.query('INSERT INTO auth.sessions(id,user_id) VALUES($1,$2)',[sid,client]);
  await db.query("INSERT INTO auth.mfa_factors VALUES(gen_random_uuid(),$1,'verified')",[client]);
  await expect(db.query('SELECT assert_workspace_access()')).rejects.toThrow('authenticator');
  await as(client,{aal:'aal2'});await db.query('SELECT assert_workspace_access()');await db.query('DELETE FROM auth.mfa_factors WHERE user_id=$1',[client]);
 });
 it('does not accept deletion without a real confirmed code, and blocks financial obligations',async()=>{
  await as();await expect(call('request_deletion')).rejects.toThrow('Confirm the code');
  await db.query("INSERT INTO account_otps(user_id,purpose,code_hash,expires_at) VALUES($1::uuid,'delete_account',encode(sha256(convert_to('123456'||$1::text,'UTF8')),'hex'),now()+interval '10 minutes')",[client]);
  expect((await call('verify_code',{purpose:'delete_account',code:'000000'})).verified).toBe(false);
  expect((await call('verify_code',{purpose:'delete_account',code:'123456'})).verified).toBe(true);
  await db.query('UPDATE profiles SET wallet_balance=10 WHERE user_id=$1',[client]);
  await expect(call('request_deletion')).rejects.toThrow('wallet');
  await db.query('UPDATE profiles SET wallet_balance=0 WHERE user_id=$1',[client]);await call('request_deletion');
  expect((await call('get')).account.deletion_request.status).toBe('pending');await expect(call('request_deletion')).rejects.toThrow('already have');await call('cancel_deletion');
 });
 it('Client Pro does not transfer to the Worker role and returns on switching back',async()=>{
  await as();expect((await db.query<{v:string}>('SELECT current_plan() v')).rows[0].v).toBe('pro');
  await db.query("INSERT INTO user_roles(user_id,role) VALUES($1,'worker');",[client]);
  await db.query("UPDATE profiles SET active_role='worker' WHERE user_id=$1",[client]);
  expect((await db.query<{v:string}>('SELECT current_plan() v')).rows[0].v).toBe('free');
  expect((await db.query<{v:boolean}>('SELECT quote_access($1) v',[client])).rows[0].v).toBe(false);
  await db.query("UPDATE profiles SET active_role='client' WHERE user_id=$1",[client]);
  expect((await db.query<{v:string}>('SELECT current_plan() v')).rows[0].v).toBe('pro');
 });
 it('export contains only the caller’s data and excludes credentials and other addresses',async()=>{
  await as(other);const e=await call('export');expect(e.account.name).toBe('Ben Lee');expect(e.addresses).toEqual([]);expect(e.account).not.toHaveProperty('encrypted_password');expect(JSON.stringify(e)).not.toContain('23 Hill Street');
 });
 it('deactivation preserves data, refuses normal access and genuinely reactivates',async()=>{
  await as(other);await call('deactivate');expect((await call('get')).account.deactivated_at).toBeTruthy();await expect(db.query('SELECT assert_workspace_access()')).rejects.toThrow('session');
  await expect(call('save_name',{first_name:'Ben',last_name:'Lee'})).rejects.toThrow('Reactivate');await call('reactivate');expect((await call('get')).account.deactivated_at).toBeNull();
 });
 it('generates one recurrence draft per index, anchored through daylight saving, without publishing or paying',async()=>{
  await as();const start='2027-03-13T09:00:00';const cfg={title:'Weekly newsletter',description:'Create our newsletter',category:'Content',pricing_type:'fixed',fixed_price:'100',tags:[],deadline:'2099-01-01T00:00:00Z',urgent:false};
  const s=(await db.query<{id:string}>("SELECT (save_recurring_schedule(NULL,'Newsletter',$1,'daily',1,'America/New_York',$2,NULL,NULL)).id",[cfg,start])).rows[0].id;
  const d1=(await db.query<{id:string}>("SELECT (prepare_recurring_occurrence($1)).id",[s])).rows[0].id;
  const d2=(await db.query<{id:string}>("SELECT (prepare_recurring_occurrence($1)).id",[s])).rows[0].id;expect(d2).toBe(d1);
  const row=(await db.query<{hours:number,deadline:string}>("SELECT extract(epoch FROM deadline_at-scheduled_at)/3600 hours,configuration->>'deadline' deadline FROM client_task_drafts WHERE id=$1",[d1])).rows[0];
  expect(Number(row.hours)).toBe(23);expect(row.deadline).toBe('');
  const post=(await db.query<{deadline:string,id:string}>('SELECT (p).* FROM start_client_draft_post($1,$2) p',[d1,{...cfg,deadline:'2099-01-01T00:00:00Z'}])).rows[0];
  expect(Date.parse(post.deadline)).toBeLessThan(Date.parse('2027-03-15'));expect((await db.query('SELECT id FROM tasks WHERE title=$1',[cfg.title])).rows).toHaveLength(0);
  const again=(await db.query<{id:string}>('SELECT (start_client_draft_post($1,$2)).id',[d1,cfg])).rows[0].id;expect(again).toBe(post.id);
 });
 it('Worker Home excludes unpaid, private, expired and paused/cancelled recurring opportunities without duplicating cards',async()=>{
  await as(worker);await db.query("UPDATE profiles SET active_role='worker' WHERE user_id=$1",[worker]);
  const due=new Date(Date.now()+7*24*3600000).toISOString();
  const insert=async(title:string,paid:boolean,preferred:string|null=null)=>(await db.query<{id:string}>("INSERT INTO tasks(client_id,title,description,category,price,status,deadline,paid_at,preferred_worker_id) VALUES($1,$2,'A real brief for this isolated fixture','Design',100,'open',$3,CASE WHEN $4 THEN now() END,$5) RETURNING id",[client,title,due,paid,preferred])).rows[0].id;
  const paid=await insert('Published opportunity',true),unpaid=await insert('Unfunded draft',false),privateTask=await insert('Private invitation',true,worker2),recurring=await insert('Recurring published opportunity',true);
  const sched=(await db.query<{id:string}>("INSERT INTO recurring_task_schedules(client_id,status,frequency) VALUES($1,'active','weekly') RETURNING id",[client])).rows[0].id;
  await db.query("INSERT INTO client_task_drafts(client_id,schedule_id,occurrence_index,status,task_id) VALUES($1,$2,0,'published',$3)",[client,sched,recurring]);
  const feed=async()=>(await db.query<{v:{id:string;recurring:unknown}[]}>('SELECT open_task_board(false) v')).rows[0].v;
  const rows=await feed();expect(rows.map(r=>r.id)).toContain(paid);expect(rows.map(r=>r.id)).toContain(recurring);expect(rows.map(r=>r.id)).not.toContain(unpaid);expect(rows.map(r=>r.id)).not.toContain(privateTask);expect(rows.filter(r=>r.id===recurring)).toHaveLength(1);expect(rows.find(r=>r.id===recurring)?.recurring).toMatchObject({frequency:'weekly'});
  await db.query("UPDATE recurring_task_schedules SET status='paused' WHERE id=$1",[sched]);expect((await feed()).map(r=>r.id)).not.toContain(recurring);
  await db.query("UPDATE recurring_task_schedules SET status='cancelled' WHERE id=$1",[sched]);expect((await feed()).map(r=>r.id)).not.toContain(recurring);
  await db.query("UPDATE tasks SET deadline=now()-interval '1 minute' WHERE id=$1",[paid]);expect((await feed()).map(r=>r.id)).not.toContain(paid);
 });

 it('lets signed-out visitors through the request check so public pages load, and still refuses an ended member session',async()=>{
  await db.query("SELECT set_config('app.role','anon',false),set_config('app.uid','',false),set_config('app.jwt','',false)");
  await db.exec('SET ROLE anon');await expect(db.query('SELECT public.check_request_access()')).resolves.toBeTruthy();
  await db.exec('RESET ROLE');await db.query("SELECT set_config('app.role','',false)");
  await as(client,{session_id:'10000000-0000-4000-8000-0000000000ff'});await db.exec('SET ROLE authenticated');
  await expect(db.query('SELECT public.check_request_access()')).rejects.toThrow('session has ended');await as();
 });

});
