-- No writes to marketplace, identity or settlement tables.
create schema growth;
revoke all on schema growth from public,anon,authenticated;
create table growth.visit(
 visitor uuid, day date default (now() at time zone 'UTC')::date,
 seen timestamptz default now(), tags jsonb not null, primary key(visitor,day)
);
-- Sixteen independent quota shards per window bound ingestion even when callers rotate visitor IDs.
-- No forwarded headers, IP addresses or persistent request identifiers are stored.
create table growth.ingress(bucket text primary key, period timestamptz not null, requests int not null);
create table growth.link(visitor uuid primary key, member uuid unique not null);
create table growth.entry(
 id uuid primary key default gen_random_uuid(), kind text not null, data jsonb not null,
 created timestamptz default now(), changed timestamptz default now()
);
create unique index growth_email on growth.entry(lower(trim(data->>'Email'))) where kind='lead';
create unique index growth_referred on growth.entry(((data->>'Referred')::uuid)) where kind='referral';
create unique index growth_code on growth.entry(lower(trim(data->>'Code'))) where kind='referral';
create unique index growth_muse on growth.entry((data->>'Month'),lower(data->>'Platform'),lower(data->>'Campaign'),lower(data->>'Content')) where kind='muse';
create table growth.history(actor uuid not null, at timestamptz default now(), action text, item uuid, snapshot jsonb);
create index growth_lead_stage on growth.entry((data->>'Stage'),id) where kind='lead';
create index growth_lead_due on growth.entry((data->>'Due'),id) where kind='lead' and data->>'Stage' not in ('Archived','Lost');
create index growth_approved_time on public.task_events(task_id,created_at) where task_state->>'status'='approved';
create index growth_open_quotes on public.quote_offers(quote_request_id) where quote_request_id is not null;
create index growth_digest on growth.history(actor,action,at desc) where action in ('digest-team','digest-founder');
create index growth_history_item on growth.history(item,at desc);
create index growth_history_action on growth.history(action,at desc);
create index growth_entry_kind on growth.entry(kind,changed desc);
create table growth.files(item uuid primary key references growth.entry, body bytea not null);
-- Trusted reconciler only. One complete USD history from inception, covered through cutoff.
create table growth.billing(
 reference text primary key, member uuid not null, occurred timestamptz not null,
 event text not null check(event in ('start','renew','cancel','fail','refund')),
 cents bigint not null check(cents>=0), monthly_cents bigint not null check(monthly_cents>=0),
 promo boolean not null, environment text not null check(environment='live'),
 archived boolean not null check(not archived),
 check(event not in ('start','renew') or (cents>0 and monthly_cents>0))
);
create index growth_billing_time on growth.billing(occurred);
create index growth_billing_member_time on growth.billing(member,occurred);
create table growth.coverage(singleton boolean primary key check(singleton), cutoff timestamptz not null);
grant usage on schema growth to service_role;
grant insert,select on growth.billing to service_role;
grant select,insert,update on growth.coverage to service_role;
do $$ declare t text; begin
 foreach t in array array['ingress','visit','link','entry','history','files','billing','coverage'] loop
 execute format('alter table growth.%I enable row level security',t);
 execute format('revoke all on growth.%I from public,anon,authenticated',t);
 end loop;
end $$;

create function public.growth_visit(v uuid, labels jsonb) returns void language plpgsql security definer set search_path='' as $$
declare shard text := (hashtext(v::text) & 15)::text;
begin
 if v is null or v::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
 or jsonb_typeof(labels) is distinct from 'object' or octet_length(labels::text)>400 then raise exception 'Invalid visit';end if;
 if exists(
 select from jsonb_each(labels) where jsonb_typeof(value)<>'string' or key not in ('source','medium','campaign','content','term')
 or (value #>> '{}') !~ '^[a-z0-9_.-]{1,40}$') then raise exception 'Invalid labels'; end if;
 -- Repeated, already recorded anonymous visits require no writes.
 if auth.uid() is null and exists(select from growth.visit where visitor=v and day=(now() at time zone 'UTC')::date) then return;end if;
 insert into growth.ingress as g values('minute:'||shard,date_trunc('minute',now()),1)
 on conflict(bucket) do update set period=excluded.period,
 requests=case when g.period=excluded.period then g.requests+1 else 1 end
 where g.period<excluded.period or (g.period=excluded.period and g.requests<(37 + (shard::int < 8)::int));
 if not found then return;end if;
 insert into growth.ingress as g values('hour:'||shard,date_trunc('hour',now()),1)
 on conflict(bucket) do update set period=excluded.period,
 requests=case when g.period=excluded.period then g.requests+1 else 1 end
 where g.period<excluded.period or (g.period=excluded.period and g.requests<750);
 if not found then return;end if;
 insert into growth.visit(visitor,tags) values(v,labels) on conflict do nothing;
 -- Link only pre-registration evidence on the same browser, once per account and visitor.
 insert into growth.link
 select v,p.user_id from public.profiles p where p.user_id=auth.uid()
 and (select min(x.seen) from growth.visit x where x.visitor=v) between p.created_at-interval '30 days' and p.created_at
 and p.created_at>now()-interval '30 days' on conflict do nothing;
end $$;
revoke all on function public.growth_visit(uuid,jsonb) from public;
grant execute on function public.growth_visit(uuid,jsonb) to anon,authenticated;

create function public.admin_growth_ops(op text, k text default '', doc jsonb default '{}', item uuid default null, attachment text default null)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
 boss boolean:=coalesce(public.is_super_admin(),false);
 result jsonb; raw bytea; prior growth.entry; key_id uuid:=coalesce(item,gen_random_uuid());
begin
 if auth.uid() is null or public.team_can('directory') is not true then raise exception 'Forbidden'; end if;
 if op='digest' then
 if k not in ('team','founder') or k is null or (k='founder' and not boss) or doc is null or length(doc::text)>1200
 or jsonb_typeof(doc->'Summary') is distinct from 'string' then raise exception 'Invalid digest';end if;
 perform pg_advisory_xact_lock(hashtext(auth.uid()::text||k));
 if not exists(select from growth.history where actor=auth.uid() and action='digest-'||k and snapshot=doc and at>now()-interval '24 hours') then
 insert into growth.history values(auth.uid(),now(),'digest-'||k,key_id,doc);
 end if;
 return 'true';
 end if;
 if op='cases' then
 if coalesce(doc->>'offset','0') !~ '^[0-9]{1,8}$' then raise exception 'Invalid page'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_array(issue,id)),'[]') from (
 select p.user_id id,c.issue from public.profiles p join auth.users u on u.id=p.user_id
 cross join lateral (values
 ('New client',p.main_role='client' and p.created_at::date>=current_date-6),
 ('No live task',p.main_role='client' and not exists(select from public.tasks t where t.client_id=p.user_id and t.financial_environment='live')),
 ('Missing bio',p.main_role='worker' and nullif(trim(p.bio),'') is null),
 ('Verification incomplete',p.main_role='worker' and p.identity_verification_status is distinct from 'verified')
 ) c(issue,needed)
 where c.needed and u.email_confirmed_at is not null
 and not exists(select from public.user_team_roles t where t.user_id=p.user_id)
 order by p.user_id,c.issue limit 51 offset coalesce((doc->>'offset')::int,0)
 ) page);
 end if;
 if op='leads' then
 if jsonb_typeof(doc) is distinct from 'object' or octet_length(doc::text)>2000 then raise exception 'Invalid filter';end if;
 if coalesce(doc->>'sort','Due') not in ('Due','Name','Stage','Category','Country')
 or length(coalesce(doc->>'query',''))>200 or coalesce(doc->>'offset','0') !~ '^[0-9]{1,8}$' then raise exception 'Invalid page';end if;
 with matches as materialized (
 select e.id,coalesce(nullif(e.data->>coalesce(doc->>'sort','Due'),''),'~') sort_value
 from growth.entry e where e.kind='lead'
 and case when k='due' then e.data->>'Due' between '0001-01-01' and to_char(current_date,'YYYY-MM-DD') and e.data->>'Stage' not in ('Archived','Lost')
 when coalesce(doc->>'stage','')='' then e.data->>'Stage'<>'Archived'
 else e.data->>'Stage'=doc->>'stage' end
 and (coalesce(doc->>'query','')='' or strpos(lower(e.data::text),lower(doc->>'query'))>0)
 ), page as (
 select * from matches order by sort_value,id limit 50 offset coalesce((doc->>'offset')::int,0)
 )
 select jsonb_build_object('total',(select count(*) from matches),
 'rows',coalesce(jsonb_agg(to_jsonb(e)||jsonb_build_object('registered',(
 select min(u.created_at) from auth.users u where u.email_confirmed_at is not null
 and lower(u.email)=lower(trim(e.data->>'Email'))
 and not exists(select from public.user_team_roles t where t.user_id=u.id)
 )) order by p.sort_value,p.id),'[]')) into result
 from page p join growth.entry e on e.id=p.id;
 return result;
 end if;
 if op in ('lead_history','activity') then
 if coalesce(doc->>'offset','0') !~ '^[0-9]{1,8}$' then raise exception 'Invalid page';end if;
 return (select coalesce(jsonb_agg(h),'[]') from (
 select * from growth.history where growth.history.item=key_id and (action='lead' or
 (op='activity' and (boss or action='follow' or (action='digest-team' and actor=auth.uid()))))
 order by at desc,ctid limit 51 offset coalesce((doc->>'offset')::int,0)
 ) h);
 end if;
 if op='read' then
 -- Refuse incomplete analytics. Bound source scans before building large JSON arrays.
 if exists(select from public.profiles offset 20000)
 or exists(select from public.tasks offset 100000)
 or exists(select from growth.entry where kind<>'lead' offset 5000)
 or (select sum(octet_length(data::text)) from growth.entry where kind<>'lead' and (boss or kind='follow'))>12582912
 or (boss and exists(select from growth.history where action='lead' and snapshot->>'Stage'='Qualified' offset 20000))
 or exists(select from public.support_tickets where status not in ('resolved','closed') offset 5000)
 or exists(select from public.quote_requests where status='open' offset 5000)
 or exists(select from public.employees offset 5000)
 or (boss and (exists(select from public.login_activity offset 200000)
 or exists(select from growth.visit offset 200000)
 or exists(select from public.quote_offers offset 100000)
 or exists(select from public.fixed_applications where selected_at is not null offset 100000)
 or exists(select from public.task_assignments offset 100000)
 or exists(select from growth.billing offset 100000)
 or exists(select from public.task_refunds where completed_at is not null offset 100000)))
 then raise exception 'Growth snapshot exceeds capacity. No partial analytics returned.'; end if;
 select jsonb_build_object(
 'boss',boss,'viewer',auth.uid(),
 'entries',(select coalesce(jsonb_agg(e order by changed desc),'[]') from growth.entry e where kind<>'lead' and (boss or kind='follow' or (kind='alerts' and data->>'User'=auth.uid()::text))),
 'leadStats',(select jsonb_build_object('qualified',count(*) filter(where data->>'Stage'='Qualified'),
 'due',count(*) filter(where nullif(data->>'Due','')::date<=current_date and data->>'Stage' not in ('Archived','Lost'))) from growth.entry where kind='lead'),
 'qualifications',(select coalesce(jsonb_agg(jsonb_build_array(h.item,h.at::date)),'[]') from growth.history h where boss and h.action='lead' and snapshot->>'Stage'='Qualified'),
 'history',(select coalesce(jsonb_agg(h),'[]') from (
 select actor,at,action,growth.history.item,jsonb_build_object('Summary',left(coalesce(snapshot->>'Summary',snapshot->>'Status',snapshot->>'Month',snapshot->>'kind'),1200)) snapshot
 from growth.history where action<>'lead' and (boss or action='follow' or (action='digest-team' and actor=auth.uid()))
 order by at desc limit 100
 ) h),
 'staff',(select coalesce(jsonb_agg(jsonb_build_object('id',user_id,'name',full_name)),'[]') from public.employees where status='active' and revoked_at is null and user_id is not null),
 'people',(select coalesce(jsonb_agg(r),'[]') from (
 select p.user_id id,p.main_role role,p.created_at joined,l.visitor
 from public.profiles p join auth.users u on u.id=p.user_id left join growth.link l on l.member=p.user_id
 where boss and u.email_confirmed_at is not null and not exists(select from public.user_team_roles t where t.user_id=p.user_id)
 ) r),
 'taskSummary',(with base as materialized (
 select t.id,t.client_id client,t.created_at posted,t.status,t.cancelled_at cancelled,
 (select min(e.created_at) from public.task_events e where e.task_id=t.id and e.task_state->>'status'='approved') completed,
 exists(select from public.fixed_applications a where a.task_id=t.id) or exists(select from public.quote_offers q where q.task_id=t.id)
 or exists(select from public.task_assignments a where a.task_id=t.id) responded
 from public.tasks t where t.financial_environment='live'
 ), clients as (
 select client,min(posted) first_post,array_agg(distinct posted::date order by posted::date) days,
 count(*) filter(where posted::date=first_day) first_count
 from (select client,posted,min(posted::date) over(partition by client) first_day from base) s group by client
 ), daily as (
 select dt,sum(posts) posts,sum(no_reply) no_reply,sum(done) done,sum(cancels) cancels from (
 select posted::date dt,count(*) posts,count(*) filter(where not responded) no_reply,0 done,0 cancels from base group by 1
 union all select completed::date,0,0,count(*),0 from base where completed is not null group by 1
 union all select cancelled::date,0,0,0,count(*) from base where cancelled is not null group by 1
 ) measures group by dt
 )
 select jsonb_build_object(
 'clients',coalesce((select jsonb_agg(jsonb_build_array(client,first_post,days,first_count)) from clients where boss),'[]'),
 'daily',coalesce((select jsonb_agg(jsonb_build_array(dt,posts,no_reply,done,cancels)) from daily where boss),'[]'),
 'open',coalesce((select jsonb_agg(jsonb_build_array(id,client)) from base where status='open' and not responded),'[]'))),
 'waiting',(select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'client',q.client_id)),'[]') from public.quote_requests q where q.status='open' and not exists(select from public.quote_offers o where o.quote_request_id=q.id)),
 'tickets',(select coalesce(jsonb_agg(jsonb_build_object('id',ticket_code,'client',user_id,'category',category)),'[]') from public.support_tickets where status not in ('resolved','closed'))
 ) into result;
 if boss then
 result:=result||jsonb_build_object(
 'traffic',(with browsers as (
 select visitor,array_agg(day order by day) days,(array_agg(tags order by day))[1] first_tags
 from growth.visit group by visitor
 ), cohorts as (
 select l.visitor,b.first_tags->>'source' src,b.first_tags->>'campaign' campaign,b.days,count(*) n
 from browsers b left join growth.link l on l.visitor=b.visitor group by 1,2,3,4
 )
 select coalesce(jsonb_agg(jsonb_build_array(visitor,src,campaign,days,n)),'[]') from cohorts),
 'quotes',(select coalesce(jsonb_agg(jsonb_build_object('at',created_at,'worker',worker_id)),'[]') from public.quote_offers q where q.task_id is null or exists(select from public.tasks t where t.id=q.task_id and t.financial_environment='live')),
 'selected',(select coalesce(jsonb_agg(jsonb_build_object('at',a.selected_at,'worker',a.worker_id)),'[]') from public.fixed_applications a join public.tasks t on t.id=a.task_id where t.financial_environment='live' and a.selected_at is not null),
 'hires',(select coalesce(jsonb_agg(jsonb_build_object('at',a.locked_at,'worker',a.worker_id)),'[]') from public.task_assignments a join public.tasks t on t.id=a.task_id where t.financial_environment='live'),
 'logins',(select coalesce(jsonb_agg(jsonb_build_object('at',signed_in_at,'id',user_id)),'[]') from (
 select user_id,max(signed_in_at) signed_in_at from public.login_activity
 group by user_id,(signed_in_at at time zone 'UTC')::date
 ) login_days),
 'cutoff',(select cutoff from growth.coverage),
 'billing',(select coalesce(jsonb_agg(r order by occurred),'[]') from (select member,occurred,event,cents,monthly_cents,promo from growth.billing where environment='live' and not archived and occurred<=(select cutoff from growth.coverage)) r),
 'refunds',(select coalesce(jsonb_agg(completed_at),'[]') from public.task_refunds where financial_environment='live' and completed_at is not null));
 end if;
 if octet_length(result::text)>16777216 then raise exception 'Growth snapshot exceeds 16 MiB';end if;
 return result;
 end if;
 if op='file' and boss then
 select to_jsonb(encode(body,'base64')) into result from growth.files where growth.files.item=key_id;
 elsif op='export' and boss and k in ('lead','report') then result:='true';
 elsif op='save' then
 if k is null or not(k in ('lead','follow','alerts') or (boss and k in ('muse','decision','referral','report','alerts'))) then raise exception 'Forbidden';end if;
 if doc is null or jsonb_typeof(doc)<>'object' or length(doc::text)>100000 or exists(select from jsonb_each(doc) where jsonb_typeof(value)<>'string' or length(key)>60) then raise exception 'Invalid fields';end if;
 if k in ('lead','follow','alerts') and length(doc::text)>12000 then raise exception 'Record too large';end if;
 if k='alerts' and exists(select from jsonb_each_text(doc) where key<>'User' and value not in ('on','off')) then raise exception 'Invalid settings';end if;
 if k='alerts' then doc:=doc||jsonb_build_object('User',auth.uid());end if;
 if k in ('follow','decision') and coalesce(doc->>'Status','') not in ('Not started','In progress','Under review','Completed','Cancelled') then raise exception 'Invalid status'; end if;
 if k='decision' and doc ? 'Report' and not exists(select from growth.entry where id=(doc->>'Report')::uuid and kind='report' and data->>'Month'=doc->>'Month') then raise exception 'Invalid report link';end if;
 if k='decision' and (coalesce(trim(doc->>'Description'),'')='' or coalesce(doc->>'Priority','') not in ('Low','Normal','High','Urgent')) then raise exception 'Invalid decision';end if;
 if k='follow' and doc->>'Case' ~* 'inactive[[:space:]]+pro' then raise exception 'Private classification';end if;
 if k='follow' and (coalesce(trim(doc->>'Case'),'')='' or nullif(doc->>'Due','') is null) then raise exception 'Missing follow-up';end if;
 if k='report' and coalesce(trim(doc->>'Text'),'')='' then raise exception 'Missing report';end if;
 if item is not null then
 select * into prior from growth.entry where id=key_id and kind=k for update;
 if not found or k in ('report','alerts') or (k='muse' and prior.data->'File' is distinct from doc->'File') then raise exception 'Invalid record';end if;
 end if;
 if nullif(doc->>'Owner','') is not null and not exists(select from public.employees where status='active' and user_id=(doc->>'Owner')::uuid and revoked_at is null) then raise exception 'Unknown employee';end if;
 if nullif(doc->>'Due','') is not null and doc->>'Due' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Invalid due date'; end if;
 perform nullif(doc->>'Due','')::date,nullif(doc->>'Last contact','')::date;
 if k='lead' and (coalesce(trim(doc->>'Name'),'')='' or coalesce(trim(doc->>'Email'),'') !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or coalesce(doc->>'Stage','') not in ('New','Contacted','Interested','Qualified','Registered','Activated','Pro prospect','Paid','Retained','Lost','Archived')) then raise exception 'Invalid email or stage';end if;
 if k in ('muse','report','decision') then
 if coalesce(doc->>'Month','') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or (doc->>'Month'||'-01')::date>current_date then raise exception 'Invalid reporting month';end if;
 end if;
 if k='muse' then
 if exists(select from unnest(array['Platform','Campaign','Content']) f where coalesce(trim(doc->>f),'')='') or exists(select from jsonb_each_text(doc) where key in ('Videos','Views','Reach','Impressions','Engagement','Likes','Comments','Shares','Clicks','Visits','Leads','Conversions') and value<>'' and value !~ '^[0-9]{1,12}$') then raise exception 'Invalid content or count';end if;
 end if;
 if k='referral' then
 if coalesce(doc->>'Eligibility','Pending') not in ('Eligible','Ineligible','Pending') then raise exception 'Invalid eligibility';end if;
 if coalesce(trim(doc->>'Evidence'),'')='' or coalesce(doc->>'Review','') not in ('Pending','Verified','Rejected')
 or (doc->>'Eligibility'='Eligible' and (doc->>'Review'<>'Verified' or nullif(doc->>'Qualified','') is null))
 or nullif(doc->>'Qualified','')::date>current_date then raise exception 'Check evidence and qualification';end if;
 if coalesce(doc->>'Code','') !~ '^[A-Za-z0-9_-]{3,40}$' or not exists(
 select from auth.users a join auth.users b on a.id<>b.id and lower(a.email)<>lower(b.email)
 where a.id=(doc->>'Referrer')::uuid and b.id=(doc->>'Referred')::uuid and a.email_confirmed_at is not null and b.email_confirmed_at is not null
 and a.created_at<b.created_at and coalesce(nullif(doc->>'Qualified','')::date,current_date)>=b.created_at::date) or (item is not null and (prior.data->'Referred' is distinct from doc->'Referred' or prior.data->'Referrer' is distinct from doc->'Referrer')) then raise exception 'Distinct verified accounts required, referrer must predate signup';end if;
 end if;
 insert into growth.entry(id,kind,data) values(key_id,k,doc) on conflict(id) do update set data=excluded.data,changed=now() where growth.entry.kind=k;
 if k='muse' and item is null and doc ? 'File' and attachment is null then raise exception 'Missing attachment';end if;
 if attachment is not null then
 if k<>'muse' or length(attachment)>7000000 then raise exception 'Invalid attachment';end if;
 raw:=decode(attachment,'base64');
 if octet_length(raw)>5000000 or octet_length(raw)=0 or coalesce(doc->>'File','') !~ '^[^/\\[:cntrl:]]{1,180}[.][a-zA-Z]{3,4}$' then raise exception 'Invalid attachment';end if;
 if not (case lower(split_part(doc->>'File','.',-1))
 when 'pdf' then substring(raw for 5)=convert_to('%PDF-','UTF8')
 when 'xlsx' then substring(raw for 4)=decode('504b0304','hex')
 when 'csv' then length(convert_from(raw,'UTF8'))>0 else false end) then raise exception 'File type mismatch';end if;
 insert into growth.files values(key_id,raw);
 end if;
 result:=to_jsonb(key_id);
 else raise exception 'Forbidden';end if;
 insert into growth.history values(auth.uid(),now(),case when op='save' then k else op end,key_id,case when op='save' then doc else jsonb_build_object('kind',k) end);
 return result;
end $$;
revoke all on function public.admin_growth_ops(text,text,jsonb,uuid,text) from public,anon;
grant execute on function public.admin_growth_ops(text,text,jsonb,uuid,text) to authenticated;
notify pgrst,'reload schema';
