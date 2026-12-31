-- No writes to marketplace, identity or settlement tables.
create schema growth;
revoke all on schema growth from public,anon,authenticated;
create table growth.visit(
 visitor uuid, day date default (now() at time zone 'UTC')::date,
 seen timestamptz default now(), tags jsonb not null, primary key(visitor,day)
);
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
create table growth.files(item uuid primary key references growth.entry, body bytea not null);
-- Trusted reconciler only. One complete USD history from inception, covered through cutoff.
create table growth.billing(
 reference text primary key, member uuid not null, occurred timestamptz not null,
 event text not null check(event in ('start','renew','cancel','fail','refund')),
 cents bigint not null check(cents>=0), monthly_cents bigint not null check(monthly_cents>=0),
 promo boolean not null, environment text not null check(environment='live'),
 archived boolean not null check(not archived),
 check(event not in ('start','renew') or cents>0)
);
create table growth.coverage(singleton boolean primary key check(singleton), cutoff timestamptz not null);
grant usage on schema growth to service_role;
grant insert,select on growth.billing to service_role;
grant select,insert,update on growth.coverage to service_role;
do $$ declare t text; begin
 foreach t in array array['visit','link','entry','history','files','billing','coverage'] loop
 execute format('alter table growth.%I enable row level security',t);
 execute format('revoke all on growth.%I from public,anon,authenticated',t);
 end loop;
end $$;

create function public.growth_visit(v uuid, labels jsonb) returns void language plpgsql security definer set search_path='' as $$
begin
 if jsonb_typeof(labels)<>'object' or length(labels::text)>400 or exists(
 select from jsonb_each_text(labels) where key not in ('source','medium','campaign','content','term')
 or value !~ '^[a-z0-9_.-]{1,40}$') then raise exception 'Invalid labels'; end if;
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
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 boss boolean:=coalesce(public.is_super_admin(),false);
 result jsonb; raw bytea; prior growth.entry; key_id uuid:=coalesce(item,gen_random_uuid());
begin
 if auth.uid() is null or public.team_can('directory') is not true then raise exception 'Forbidden'; end if;
 if op='digest' then
 if k not in ('team','founder') or k is null or (k='founder' and not boss) or length(doc::text)>1200
 or jsonb_typeof(doc->'Summary') is distinct from 'string' then raise exception 'Invalid digest';end if;
 perform pg_advisory_xact_lock(hashtext(auth.uid()::text||k));
 if not exists(select from growth.history where actor=auth.uid() and action='digest-'||k and snapshot=doc and at>now()-interval '24 hours') then
 insert into growth.history values(auth.uid(),now(),'digest-'||k,key_id,doc);
 end if;
 return 'true';
 end if;
 if op='read' then
 select jsonb_build_object(
 'boss',boss,'viewer',auth.uid(),
 'entries',(select coalesce(jsonb_agg(e order by changed desc),'[]') from growth.entry e where boss or kind in ('lead','follow') or (kind='alerts' and data->>'User'=auth.uid()::text)),
 'history',(select coalesce(jsonb_agg(h order by at desc),'[]') from growth.history h where boss or action in ('lead','follow') or (action='digest-team' and actor=auth.uid())),
 'staff',(select coalesce(jsonb_agg(jsonb_build_object('id',user_id,'name',full_name)),'[]') from public.employees where status='active' and revoked_at is null and user_id is not null),
 'people',(select coalesce(jsonb_agg(r),'[]') from (
 select p.user_id id,p.name,p.email,p.main_role role,p.created_at joined,p.last_seen_at seen,
 p.identity_verification_status verification, nullif(trim(p.bio),'') is not null bio,
 case when boss then l.visitor end visitor
 from public.profiles p join auth.users u on u.id=p.user_id left join growth.link l on l.member=p.user_id
 where u.email_confirmed_at is not null and not exists(select from public.user_team_roles t where t.user_id=p.user_id)
 ) r),
 'tasks',(select coalesce(jsonb_agg(r),'[]') from (
 select t.id,t.client_id client,t.created_at posted,t.status,t.cancelled_at cancelled,
 (select min(e.created_at) from public.task_events e where e.task_id=t.id and e.task_state->>'status'='approved') completed,
 exists(select from public.fixed_applications a where a.task_id=t.id) or exists(select from public.quote_offers q where q.task_id=t.id)
 or exists(select from public.task_assignments a where a.task_id=t.id) responded
 from public.tasks t where t.financial_environment='live') r),
 'waiting',(select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'client',q.client_id)),'[]') from public.quote_requests q where q.status='open' and not exists(select from public.quote_offers o where o.quote_request_id=q.id)),
 'tickets',(select coalesce(jsonb_agg(jsonb_build_object('id',ticket_code,'client',user_id,'category',category)),'[]') from public.support_tickets where status not in ('resolved','closed'))
 ) into result;
 if boss then
 result:=result||jsonb_build_object(
 'visits',(select coalesce(jsonb_agg(x order by seen),'[]') from growth.visit x),
 'quotes',(select coalesce(jsonb_agg(jsonb_build_object('at',created_at,'worker',worker_id)),'[]') from public.quote_offers q where q.task_id is null or exists(select from public.tasks t where t.id=q.task_id and t.financial_environment='live')),
 'selected',(select coalesce(jsonb_agg(jsonb_build_object('at',a.selected_at,'worker',a.worker_id)),'[]') from public.fixed_applications a join public.tasks t on t.id=a.task_id where t.financial_environment='live' and a.selected_at is not null),
 'hires',(select coalesce(jsonb_agg(jsonb_build_object('at',a.locked_at,'worker',a.worker_id)),'[]') from public.task_assignments a join public.tasks t on t.id=a.task_id where t.financial_environment='live'),
 'logins',(select coalesce(jsonb_agg(jsonb_build_object('at',signed_in_at,'id',user_id)),'[]') from public.login_activity),
 'cutoff',(select cutoff from growth.coverage),
 'billing',(select coalesce(jsonb_agg(r order by occurred),'[]') from (select member,occurred,event,cents,monthly_cents,promo from growth.billing where environment='live' and not archived and occurred<=(select cutoff from growth.coverage)) r),
 'refunds',(select coalesce(jsonb_agg(completed_at),'[]') from public.task_refunds where financial_environment='live' and completed_at is not null));
 end if;
 return result;
 end if;
 if op='file' and boss then
 select to_jsonb(encode(body,'base64')) into result from growth.files where growth.files.item=key_id;
 elsif op='export' and (boss or k='lead') then result:='true';
 elsif op='save' then
 if k is null or not(k in ('lead','follow','alerts') or (boss and k in ('muse','decision','referral','report','alerts'))) then raise exception 'Forbidden';end if;
 if doc is null or jsonb_typeof(doc)<>'object' or length(doc::text)>100000 or exists(select from jsonb_each(doc) where jsonb_typeof(value)<>'string' or length(key)>60) then raise exception 'Invalid fields';end if;
 if k='alerts' then doc:=doc||jsonb_build_object('User',auth.uid());end if;
 if k in ('follow','decision') and coalesce(doc->>'Status','') not in ('Not started','In progress','Under review','Completed','Cancelled') then raise exception 'Invalid status'; end if;
 if k='decision' and doc ? 'Report' and not exists(select from growth.entry where id=(doc->>'Report')::uuid and kind='report' and data->>'Month'=doc->>'Month') then raise exception 'Invalid report link';end if;
 if k='decision' and (coalesce(trim(doc->>'Description'),'')='' or coalesce(doc->>'Priority','') not in ('Low','Normal','High','Urgent')) then raise exception 'Invalid decision';end if;
 if k='follow' and (coalesce(trim(doc->>'Case'),'')='' or nullif(doc->>'Due','') is null) then raise exception 'Missing follow-up';end if;
 if k='report' and coalesce(trim(doc->>'Text'),'')='' then raise exception 'Missing report';end if;
 if item is not null then
 select * into prior from growth.entry where id=key_id and kind=k for update;
 if not found or k in ('report','alerts') or (k='muse' and prior.data->'File' is distinct from doc->'File') then raise exception 'Invalid record';end if;
 end if;
 if nullif(doc->>'Owner','') is not null and not exists(select from public.employees where status='active' and user_id=(doc->>'Owner')::uuid and revoked_at is null) then raise exception 'Unknown employee';end if;
 perform nullif(doc->>'Due','')::date,nullif(doc->>'Last contact','')::date;
 if k='lead' and (coalesce(trim(doc->>'Name'),'')='' or coalesce(trim(doc->>'Email'),'') !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or coalesce(doc->>'Stage','') not in ('New','Contacted','Interested','Qualified','Registered','Activated','Pro prospect','Paid','Retained','Lost','Archived')) then raise exception 'Invalid email or stage';end if;
 if k in ('muse','report','decision') then
 if coalesce(doc->>'Month','') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or (doc->>'Month'||'-01')::date>current_date then raise exception 'Invalid reporting month';end if;
 end if;
 if k='muse' then
 if exists(select from unnest(array['Platform','Campaign','Content']) f where coalesce(trim(doc->>f),'')='') or exists(select from jsonb_each_text(doc) where key in ('Videos','Views','Reach','Impressions','Engagement','Likes','Comments','Shares','Clicks','Visits','Leads','Conversions') and value<>'' and value !~ '^[0-9]{1,12}$') then raise exception 'Invalid content or count';end if;
 end if;
 if k='referral' then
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
