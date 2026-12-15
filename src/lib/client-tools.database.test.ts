import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
const client='00000000-0000-4000-8000-000000000001';const other='00000000-0000-4000-8000-000000000002';const worker='00000000-0000-4000-8000-000000000003';
const config={title:'Banner',description:'Create a banner',category:'Design',pricing_type:'fixed',fixed_price:'100',hourly_rate:'',max_hours:'',deadline:'2027-12-12T12:00:00Z',tags:['Design'],urgent:false};
let db:PGlite;
const as=async(id:string)=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('app.user_id',$1,false)",[id]);};
const count=async(table:string)=>(await db.query<{n:number}>(`SELECT count(*)::int AS n FROM public.${table}`)).rows[0].n;
const template=async(name:string)=>(await db.query<{id:string}>('SELECT (public.save_task_template(NULL,$1,$2)).id',[name,config])).rows[0].id;
const schedule=async(name:string)=>(await db.query<{id:string}>("SELECT (public.save_recurring_schedule(NULL,$1,$2,'daily',1,'Asia/Kolkata',(now() AT TIME ZONE 'Asia/Kolkata')+interval '1 hour',NULL,3)).id",[name,config])).rows[0].id;
describe('Client Tools server permissions and persistence',()=>{
  beforeAll(async()=>{
    db=new PGlite();
    await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
      GRANT USAGE ON SCHEMA auth TO authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
      CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,plan text DEFAULT 'pro',access_revoked boolean DEFAULT false);
      CREATE TABLE public.user_roles(user_id uuid,role text);
      INSERT INTO public.profiles(user_id) VALUES('${client}'),('${other}'),('${worker}');
      INSERT INTO public.user_roles VALUES('${client}','client'),('${other}','client'),('${worker}','worker');
      CREATE FUNCTION public.current_plan() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT plan FROM public.profiles WHERE user_id=auth.uid() $$;
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,description text,category text,price numeric,platform_fee numeric DEFAULT 8,protection_fee numeric DEFAULT 0,status text DEFAULT 'open',locked_by uuid,paid_at timestamptz,payment_reference text,pricing_type text DEFAULT 'fixed',hourly_charge_status text);
      CREATE TABLE public.pending_task_posts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text,description text,category text,price numeric,deadline timestamptz,tags text[],urgent boolean,status text DEFAULT 'awaiting_payment',task_id uuid);
      CREATE TABLE public.task_refunds(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,client_id uuid,payment_id text,amount numeric,currency text,status text,completed_at timestamptz,created_at timestamptz DEFAULT now(),provider_reference text);
      CREATE TABLE public.task_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,event text,task_state jsonb,previous_state jsonb,created_at timestamptz DEFAULT now());
      CREATE TABLE public.favorite_workers(client_id uuid,worker_id uuid,PRIMARY KEY(client_id,worker_id)); GRANT SELECT ON public.favorite_workers TO authenticated; ALTER TABLE public.favorite_workers ENABLE ROW LEVEL SECURITY; CREATE POLICY own_favorites ON public.favorite_workers FOR SELECT TO authenticated USING(client_id=(SELECT auth.uid()));
      CREATE FUNCTION public.set_favorite_worker(_worker_id uuid,_favorite boolean) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN IF _favorite THEN INSERT INTO public.favorite_workers VALUES(auth.uid(),_worker_id) ON CONFLICT DO NOTHING; ELSE DELETE FROM public.favorite_workers WHERE client_id=auth.uid() AND worker_id=_worker_id; END IF; RETURN _favorite;END $$;
      CREATE FUNCTION public.ring_users() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$;
      CREATE FUNCTION public.start_task_post(_title text,_description text,_category text,_price numeric,_deadline timestamptz,_tags text[],_urgent boolean) RETURNS public.pending_task_posts LANGUAGE plpgsql AS $$ DECLARE p public.pending_task_posts; BEGIN IF _deadline<=now() THEN RAISE EXCEPTION 'Choose a future deadline'; END IF; INSERT INTO public.pending_task_posts(client_id,title,description,category,price,deadline,tags,urgent) VALUES(auth.uid(),_title,_description,_category,_price,_deadline,_tags,_urgent) RETURNING * INTO p; RETURN p; END $$;
      CREATE FUNCTION public.post_hourly_task(_title text,_description text,_category text,_rate numeric,_max_hours numeric,_deadline timestamptz,_tags text[],_urgent boolean) RETURNS public.tasks LANGUAGE plpgsql AS $$ DECLARE t public.tasks;BEGIN IF _max_hours < 0.25 OR _max_hours > 24 THEN RAISE EXCEPTION 'Enter the maximum hours (from 0.25 to 24)'; END IF; INSERT INTO public.tasks(client_id,title,description,category,price,pricing_type) VALUES(auth.uid(),_title,_description,_category,_rate*_max_hours,'hourly') RETURNING * INTO t;RETURN t;END $$;
    `);
    for(const file of ['0108_client_tools_templates_recurrence_activity_insights.sql','0109_client_tools_receipts_activity_and_preselection.sql','0110_preview_client_recurring_occurrences.sql'])await db.exec(readFileSync(new URL(`../../drizzle/migrations/${file}`,import.meta.url),'utf8'));
    await db.exec(`ALTER TABLE public.tasks ADD COLUMN hourly_rate numeric, ADD COLUMN hours_worked numeric; ALTER TABLE public.profiles ADD COLUMN name text; UPDATE public.profiles SET name='Asha Worker' WHERE user_id='${worker}';
      CREATE TABLE public.task_time_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,worker_id uuid,started_at timestamptz DEFAULT now(),ended_at timestamptz);`);
    await db.exec(readFileSync(new URL('../../drizzle/migrations/0113_activity_transactions_search_pro_favorites_hourly_timer.sql',import.meta.url),'utf8'));
    const spellingSql=readFileSync(new URL('../../drizzle/migrations/0125_british_spelling_messages.sql',import.meta.url),'utf8');
    await db.exec(spellingSql.slice(spellingSql.indexOf('CREATE OR REPLACE FUNCTION public.set_favorite_worker')));
    await db.exec(readFileSync(new URL('../../drizzle/migrations/0119_remove_hourly_24_hour_ceiling.sql',import.meta.url),'utf8'));
    const budgetSql=readFileSync(new URL('../../drizzle/migrations/0120_remove_task_budget_upper_limits.sql',import.meta.url),'utf8');
    await db.exec(budgetSql.slice(budgetSql.indexOf('-- Saved configurations'),budgetSql.indexOf('-- Existing fixed-price placements')));
    await db.exec(readFileSync(new URL('../../drizzle/migrations/0129_accurate_activity_statuses_and_transactions.sql',import.meta.url),'utf8'));
    await as(client);
  },30000);
  afterAll(async()=>{await db?.close();});
  it('creates, edits, duplicates and deletes a template without publishing or charging',async()=>{
    await as(client);const id=await template('Design template');await db.query('SELECT public.save_task_template($1,$2,$3)',[id,'Updated',config]);const copy=await template('Copy of Updated');expect(copy).not.toBe(id);expect(await count('tasks')).toBe(0);expect(await count('pending_task_posts')).toBe(0);await db.query('SELECT public.delete_task_template($1)',[copy]);expect((await db.query<{name:string}>('SELECT name FROM public.task_templates WHERE id=$1',[id])).rows[0].name).toBe('Updated');
  });
  it('strips payment references, assignments and authorization flags on the server',async()=>{
    const parsed=(await db.query<{c:Record<string,unknown>}>('SELECT public.clean_task_configuration($1) AS c',[{...config,payment_reference:'old',locked_by:worker,cardAuthorized:true,reserved_funds:100}])).rows[0].c;expect(parsed).not.toHaveProperty('payment_reference');expect(parsed).not.toHaveProperty('locked_by');expect(parsed).not.toHaveProperty('cardAuthorized');expect(parsed).not.toHaveProperty('reserved_funds');
  });
  it('enforces the $5 floor and accepts stored hourly configurations above 24 hours',async()=>{
    await expect(db.query('SELECT public.clean_task_configuration($1)',[{...config,fixed_price:'4.99'}])).rejects.toThrow('Fixed price');expect((await db.query<{c:{max_hours:string}}>('SELECT public.clean_task_configuration($1) AS c',[{...config,pricing_type:'hourly',hourly_rate:'40',max_hours:'1000'}])).rows[0].c.max_hours).toBe('1000');
  });
  it('retains templates on downgrade but refuses Pro management and spending; Free activity works',async()=>{
    await as(client);await db.query("UPDATE public.profiles SET plan='free' WHERE user_id=$1",[client]);expect(await count('task_templates')).toBe(1);await expect(template('Free denied')).rejects.toThrow('Client Pro');await expect(db.query('SELECT public.client_spending_records()')).rejects.toThrow('Client Pro');expect((await db.query<{r:{total:number}}>('SELECT public.client_activity_records() AS r')).rows[0].r.total).toBe(0);await db.query("UPDATE public.profiles SET plan='pro' WHERE user_id=$1",[client]);
  });
  it('prevents another client from reading or editing templates and private worker notes',async()=>{
    await as(client);await db.query('SELECT public.set_preferred_worker($1,true)',[worker]);await db.query('SELECT public.save_preferred_worker_note($1,$2)',[worker,'Private communication note']);const id=(await db.query<{id:string}>('SELECT id FROM public.task_templates LIMIT 1')).rows[0].id;await as(other);await expect(db.query('SELECT public.save_task_template($1,$2,$3)',[id,'Stolen',config])).rejects.toThrow('not found');await expect(db.query('SELECT public.save_preferred_worker_note($1,$2)',[worker,'Stolen'])).rejects.toThrow('Save this worker first');await db.exec('SET ROLE authenticated');expect(await count('task_templates')).toBe(0);expect((await db.query('SELECT private_note FROM public.favorite_workers')).rows).toEqual([]);await as(client);
  });
  it('calculates monthly dates from the anchor and preserves wall time across DST',async()=>{
    const rows=await db.query<{feb:string;mar:string;dst:string}>("SELECT public.recurring_occurrence('2027-01-31 09:00','monthly',1,1,'UTC')::text AS feb,public.recurring_occurrence('2027-01-31 09:00','monthly',1,2,'UTC')::text AS mar,public.recurring_occurrence('2027-03-13 09:00','daily',1,1,'America/New_York')::text AS dst");expect(rows.rows[0].feb).toContain('2027-02-28 09:00');expect(rows.rows[0].mar).toContain('2027-03-31 09:00');expect(rows.rows[0].dst).toContain('2027-03-14 13:00');
  });
  it('generates one unique private draft without publishing, and stops when paused or downgraded',async()=>{
    await as(client);const id=await schedule('Daily banners');await db.query("UPDATE public.recurring_task_schedules SET next_run_at=now()-interval '10 minutes' WHERE id=$1",[id]);await db.exec('SELECT public.generate_recurring_drafts_internal(); SELECT public.generate_recurring_drafts_internal();');expect(await count('client_task_drafts')).toBe(1);expect(await count('tasks')).toBe(0);await db.query("SELECT public.set_recurring_schedule_status($1,'paused')",[id]);await db.query("UPDATE public.recurring_task_schedules SET next_run_at=now()-interval '10 minutes' WHERE id=$1",[id]);await db.exec('SELECT public.generate_recurring_drafts_internal()');expect(await count('client_task_drafts')).toBe(1);await db.query("UPDATE public.profiles SET plan='free' WHERE user_id=$1",[client]);await db.query("UPDATE public.recurring_task_schedules SET status='active' WHERE id=$1",[id]);await db.exec('SELECT public.generate_recurring_drafts_internal()');expect(await count('client_task_drafts')).toBe(1);await db.query("UPDATE public.profiles SET plan='pro' WHERE user_id=$1",[client]);await db.query("UPDATE public.recurring_task_schedules SET status='paused' WHERE id=$1",[id]);
  });
  it('previews five future dates while respecting maximum repetitions',async()=>{
    await as(client);const r=(await db.query<{r:string[]}>("SELECT public.preview_recurring_occurrences((now() AT TIME ZONE 'UTC')+interval '1 day','daily',1,'UTC',NULL,3,0) AS r")).rows[0].r;expect(r).toHaveLength(3);expect(new Date(r[1]).getTime()-new Date(r[0]).getTime()).toBe(86400000);
  });
  it('cancels future occurrences without deleting drafts or schedule history',async()=>{
    await as(client);const id=await schedule('Cancelled schedule');await db.query("SELECT public.set_recurring_schedule_status($1,'cancelled')",[id]);expect((await db.query<{status:string}>('SELECT status FROM public.recurring_task_schedules WHERE id=$1',[id])).rows[0].status).toBe('cancelled');await expect(db.query("SELECT public.set_recurring_schedule_status($1,'active')",[id])).rejects.toThrow('already ended');expect(await count('client_task_drafts')).toBe(1);
  });
  it('uses one pending post on repeated draft review and preserves preferred selection without assignment',async()=>{
    await as(client);const draft=(await db.query<{id:string}>('SELECT id FROM public.client_task_drafts LIMIT 1')).rows[0].id;const a=(await db.query<{id:string}>('SELECT (public.start_client_draft_post($1,$2,$3)).id',[draft,config,worker])).rows[0].id;const b=(await db.query<{id:string}>('SELECT (public.start_client_draft_post($1,$2,$3)).id',[draft,config,worker])).rows[0].id;expect(a).toBe(b);expect(await count('pending_task_posts')).toBe(1);expect(await count('tasks')).toBe(0);await as(other);await expect(db.query('SELECT public.start_client_draft_post($1,$2,NULL)',[draft,config])).rejects.toThrow('Draft not found');await db.exec('SET ROLE authenticated');expect(await count('client_task_drafts')).toBe(0);expect(await count('recurring_task_schedules')).toBe(0);await as(client);
  });
  it('spends the actual confirmed amount, deducts only matched completed refunds, excludes pending hours and other clients',async()=>{
    await as(client);const t=(await db.query<{id:string}>("INSERT INTO public.tasks(client_id,title,category,price,paid_at,payment_reference,status) VALUES($1,'Banner','Design',100,now(),'whop:pay_receipt','approved') RETURNING id",[client])).rows[0].id;await db.query("SELECT public.record_task_receipt_internal($1,'whop:pay_receipt',110,'usd')",[t]);await db.query("INSERT INTO public.task_refunds(task_id,client_id,payment_id,amount,currency,status,completed_at) VALUES($1,$2,'pay_receipt',20,'usd','completed',now()),($1,$2,'pay_receipt',5,'usd','pending',NULL)",[t,client]);await db.query("INSERT INTO public.tasks(client_id,title,category,price,paid_at,received_payment_amount,received_payment_currency,pricing_type,hourly_charge_status) VALUES($1,'Pending hours','Design',100,now(),110,'USD','hourly','pending')",[client]);const records=(await db.query<{r:{amount:number}[]}>('SELECT public.client_spending_records() AS r')).rows[0].r;expect(records.map(r=>Number(r.amount)).sort((a,b)=>a-b)).toEqual([-20,110]);await as(other);expect((await db.query<{r:unknown[]}>('SELECT public.client_spending_records() AS r')).rows[0].r).toEqual([]);await as(client);
  });
  it('filters actual activity transitions and opens no access to another client history',async()=>{
    await as(client);const t=(await db.query<{id:string}>('SELECT id FROM public.tasks LIMIT 1')).rows[0].id;await db.query("INSERT INTO public.task_events(task_id,event,task_state,previous_state) VALUES($1,'changed',$2,$3)",[t,{status:'locked',locked_by:worker},{status:'open'}]);const r=(await db.query<{r:{records:{event:string;task_id:string}[];total:number}}> ("SELECT public.client_activity_records(NULL,NULL,'assignment','Banner','successful',false,0) AS r")).rows[0].r;expect(r.total).toBe(1);expect(r.records[0]).toMatchObject({event:'assignment',task_id:t});await as(other);expect((await db.query<{r:{total:number}}>('SELECT public.client_activity_records() AS r')).rows[0].r.total).toBe(0);await as(client);
  });
  it('gives every completed paid task its transaction and searches without minding spaces, capitals or worker names',async()=>{
    await as(client);const t=(await db.query<{id:string}>("INSERT INTO public.tasks(client_id,title,category,price,platform_fee,paid_at,payment_reference,status,locked_by) VALUES($1,'Logo refresh','Design',50,4,now(),'whop:pay_done','approved',$2) RETURNING id",[client,worker])).rows[0].id;
    await db.query("INSERT INTO public.task_events(task_id,event,task_state,previous_state) VALUES($1,'changed',$2,$3)",[t,{status:'approved',paid_at:'2026-12-01',payment_reference:'whop:pay_done'},{status:'submitted',paid_at:'2026-12-01',payment_reference:'whop:pay_done'}]);
    type R={r:{total:number;records:{event:string;transaction_reference:string|null;worker_name:string|null;transaction:{work:number;fee:number}|null}[]}};
    const found=(await db.query<R>("SELECT public.client_activity_records(NULL,NULL,'completion','  LOGO Refresh ',NULL,false,0) AS r")).rows[0].r;
    expect(found.total).toBe(1);expect(found.records[0]).toMatchObject({event:'completion',transaction_reference:'whop:pay_done',worker_name:'Asha Worker'});expect(Number(found.records[0].transaction?.work)).toBe(50);expect(Number(found.records[0].transaction?.fee)).toBe(4);
    expect((await db.query<R>("SELECT public.client_activity_records(NULL,NULL,NULL,'asha',NULL,false,0) AS r")).rows[0].r.total).toBeGreaterThan(0);
    expect((await db.query<R>("SELECT public.client_activity_records(NULL,NULL,NULL,'no such task',NULL,false,0) AS r")).rows[0].r.total).toBe(0);
  });
  it('labels disputed and taken-down tasks correctly and keeps transaction details without an old payment reference',async()=>{
    await as(client);
    const disputed=(await db.query<{id:string}>("INSERT INTO public.tasks(client_id,title,category,price,paid_at,payment_reference,status) VALUES($1,'Disputed work','Design',60,now(),'whop:pay_disputed','disputed') RETURNING id",[client])).rows[0].id;
    const takenDown=(await db.query<{id:string}>("INSERT INTO public.tasks(client_id,title,category,price,status) VALUES($1,'Taken down work','Design',60,'taken_down') RETURNING id",[client])).rows[0].id;
    const legacy=(await db.query<{id:string}>("INSERT INTO public.tasks(client_id,title,category,price,platform_fee,paid_at,status) VALUES($1,'Legacy completion','Design',40,2.4,now(),'resolved') RETURNING id",[client])).rows[0].id;
    await db.query("INSERT INTO public.task_events(task_id,event,task_state,previous_state) VALUES($1,'changed',$2,$3),($4,'changed',$5,$6),($7,'changed',$8,$9)",[disputed,{status:'disputed',paid_at:'2026-12-01',payment_reference:'whop:pay_disputed'},{status:'locked'},takenDown,{status:'taken_down'},{status:'open'},legacy,{status:'resolved',paid_at:'2026-12-01'},{status:'submitted',paid_at:'2026-12-01'}]);
    type R={r:{records:{title:string;status:string;transaction_reference:string|null;transaction:{work:number}|null}[]}};
    const records=(await db.query<R>('SELECT public.client_activity_records() AS r')).rows[0].r.records;
    expect(records.find(r=>r.title==='Disputed work')?.status).toBe('disputed');
    expect(records.find(r=>r.title==='Taken down work')?.status).toBe('taken_down');
    const completion=records.find(r=>r.title==='Legacy completion');
    expect(completion?.status).toBe('successful');expect(completion?.transaction_reference).toBeNull();expect(Number(completion?.transaction?.work)).toBe(40);
  });
  it('lets only Pro clients add favorites, while a Free client can still remove one',async()=>{
    await as(client);await db.query('SELECT public.set_favorite_worker($1,true)',[worker]);expect(await count('favorite_workers')).toBeGreaterThan(0);
    await db.exec(`UPDATE public.profiles SET plan='free' WHERE user_id='${client}'`);
    await db.query('SELECT public.set_favorite_worker($1,false)',[worker]);
    await expect(db.query('SELECT public.set_favorite_worker($1,true)',[worker])).rejects.toThrow('Favourites are part of Client Pro');
    await db.exec(`UPDATE public.profiles SET plan='pro' WHERE user_id='${client}'`);
  });
  it('starts the hourly timer when the worker is assigned and stops it when the work is sent in',async()=>{
    await as(client);const entries=async(id:string)=>(await db.query<{running:boolean}>('SELECT ended_at IS NULL AS running FROM public.task_time_entries WHERE task_id=$1 ORDER BY started_at',[id])).rows.map(r=>r.running);
    const hourly=(await db.query<{id:string}>("INSERT INTO public.tasks(client_id,title,category,price,pricing_type,status) VALUES($1,'Hourly job','Design',20,'hourly','open') RETURNING id",[client])).rows[0].id;
    const fixedTask=(await db.query<{id:string}>("INSERT INTO public.tasks(client_id,title,category,price,status) VALUES($1,'Fixed job','Design',20,'open') RETURNING id",[client])).rows[0].id;
    await db.query("UPDATE public.tasks SET status='locked',locked_by=$2 WHERE id IN ($1,$3)",[hourly,worker,fixedTask]);
    expect(await entries(hourly)).toEqual([true]);expect(await entries(fixedTask)).toEqual([]);
    await db.query("UPDATE public.tasks SET status='submitted' WHERE id=$1",[hourly]);expect(await entries(hourly)).toEqual([false]);
    await db.query("UPDATE public.tasks SET status='locked' WHERE id=$1",[hourly]);expect(await entries(hourly)).toEqual([false]);
  });
});
