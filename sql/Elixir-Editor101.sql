-- Installed paused. Only an authenticated administrator can switch on scheduled processing.
create table elixir_editorial.ai_settings101 (
 singleton boolean primary key default true check(singleton), enabled boolean not null default false,
 baseline_day date, baseline_extra numeric not null default 0 check(baseline_extra between 0 and 10000)
);
insert into elixir_editorial.ai_settings101 default values;
create table elixir_editorial.ai_jobs101 (
 id uuid primary key default gen_random_uuid(), item uuid references elixir_editorial.items(id) on delete set null,
 version timestamptz not null, created timestamptz not null default now(), ticket uuid unique default gen_random_uuid(),
 receipt uuid unique, state text not null default 'waiting', units numeric not null default 80,
 measured boolean not null default false, proposal jsonb, flags jsonb, request_id bigint
);
create index ai_item101 on elixir_editorial.ai_jobs101(item,version);
create index ai_time101 on elixir_editorial.ai_jobs101(created);
alter table elixir_editorial.ai_settings101 enable row level security;
alter table elixir_editorial.ai_jobs101 enable row level security;
revoke all on elixir_editorial.ai_settings101,elixir_editorial.ai_jobs101 from public,anon,authenticated;

create view elixir_editorial.ai_candidates101 with (security_invoker=true) as
 select i.id,i.changed,i.entry,i.added from elixir_editorial.items i
 where i.stage='pending' and i.expires>=(now() at time zone 'Asia/Damascus')::date
 and i.entry->>'kind' in ('shift','job','investment')
 and i.entry->>'summary' not like 'عن الفرصة: %'
 and exists(select from elixir_editorial.sources760 s where s.active and
 ((i.entry->>'url' ~ '^https://t[.]me/s/[A-Za-z0-9_]+/[0-9]+$' and s.url like 'https://t.me/%'
   and split_part(rtrim(s.url,'/'),'/',-1)=split_part(i.entry->>'url','/',5))
 or (i.entry->>'url' like 'https://%' and split_part(s.url,'/',3)=split_part(i.entry->>'url','/',3)
   and split_part(s.url,'/',3) in ('leshla.com','www.biomedpharma-sy.com','www.unipharma-sy.com','www.dalelo.com','doushesh.com'))));
revoke all on elixir_editorial.ai_candidates101 from public,anon,authenticated;

create function elixir_editorial.ai_dispatch101(target uuid default null) returns text
language plpgsql set search_path='' as $$
declare settings elixir_editorial.ai_settings101; candidate record; job elixir_editorial.ai_jobs101;
 today date:=(now() at time zone 'UTC')::date; start_at timestamptz:=today::timestamp at time zone 'UTC';
begin
 select * into settings from elixir_editorial.ai_settings101 for update;
 if not settings.enabled then return 'paused';end if;
 update elixir_editorial.ai_jobs101 set state='timeout',ticket=null,receipt=null,
  units=case when state='waiting' then 0 else units end
 where state in ('waiting','running') and created<now()-interval '3 minutes';
 if exists(select from elixir_editorial.ai_jobs101 where state in ('waiting','running')) then return 'busy';end if;
 if now()>=start_at+interval '23 hours 56 minutes' or
   (select coalesce(bool_or(state='quota'),false)
    from elixir_editorial.ai_jobs101 where created>=start_at) or
   (select coalesce(sum(units),0)+80+case when settings.baseline_day=today then settings.baseline_extra else 0 end>9000
    from elixir_editorial.ai_jobs101 where created>=start_at) then return 'limit';end if;
 if target is null and (select count(*) from elixir_editorial.ai_jobs101 where state in ('failed','timeout') and created>now()-interval '1 hour')>=3 then return 'cooldown';end if;
 select c.* into candidate from elixir_editorial.ai_candidates101 c
 where (target is null or c.id=target)
 and (target is not null or not exists(select from elixir_editorial.ai_jobs101 j where j.item=c.id and j.version=c.changed
 and (j.state in ('ready','review') or j.created>=start_at)))
 order by c.added,c.id limit 1;
 if not found then return 'empty';end if;
 insert into elixir_editorial.ai_jobs101(item,version) values(candidate.id,candidate.changed) returning * into job;
 update elixir_editorial.ai_jobs101 set request_id=net.http_post(
 url:='https://elixir-society.elixir-culture26.workers.dev/api/editor101',
 body:=jsonb_build_object('ticket',job.ticket),timeout_milliseconds:=110000) where id=job.id;
 return 'queued';
end $$;
revoke all on function elixir_editorial.ai_dispatch101(uuid) from public,anon,authenticated;

create function elixir_internal101.editor101(op text,secret uuid,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare job elixir_editorial.ai_jobs101; settings elixir_editorial.ai_settings101; src jsonb;
 today date:=(now() at time zone 'UTC')::date; start_at timestamptz:=today::timestamp at time zone 'UTC';
 used numeric; charged numeric; status text; adjustment numeric; measured_ok boolean;
begin
 if op='claim' then
  update elixir_editorial.ai_jobs101 set state='running',ticket=null,receipt=gen_random_uuid()
   where ticket=secret and state='waiting' and created>now()-interval '2 minutes'
   and (select enabled from elixir_editorial.ai_settings101) returning * into job;
  if not found then return '{}'::jsonb;end if;
  select entry into src from elixir_editorial.ai_candidates101 where id=job.item and changed=job.version;
  if not found then
   update elixir_editorial.ai_jobs101 set state='stale',receipt=null,units=0 where id=job.id;
   return '{}'::jsonb;
  end if;
  return jsonb_build_object('receipt',job.receipt,'kind',src->>'kind','title',src->>'title','summary',src->>'summary','area',src->>'area');
 elsif op='finish' then
  select * into job from elixir_editorial.ai_jobs101 where receipt=secret and state='running' and created>now()-interval '3 minutes' for update;
  if not found then return '{}'::jsonb;end if;
  status:=args->>'state';
  if status is null or status not in ('ready','review','failed','quota') or length(args::text)>6000
    or (status='ready' and (jsonb_typeof(args->'data') is distinct from 'object' or jsonb_typeof(args->'flags') is distinct from 'array')) then raise exception 'Invalid proposal';end if;
  measured_ok:=coalesce((args->>'input') ~ '^[1-9][0-9]{0,5}$' and (args->>'output') ~ '^[1-9][0-9]{0,5}$',false);
  -- GLM-4.7 Flash, 5500 and 36400 neurons per million tokens. Reserve 80 when usage is unavailable.
  charged:=case when measured_ok then ceil(((args->>'input')::numeric*0.0055+(args->>'output')::numeric*0.0364)*100)/100 else 80 end;
  if status='ready' and not exists(select from elixir_editorial.ai_candidates101 where id=job.item and changed=job.version) then status:='stale';end if;
  update elixir_editorial.ai_jobs101 set receipt=null,state=status,units=charged,measured=measured_ok,
   proposal=case when status='ready' then args->'data' end,flags=args->'flags' where id=job.id;
  return jsonb_build_object('state',status);
 end if;
 if auth.uid() is null or not exists(select from public.elixir_admins a join auth.users u on u.id=a.user_id where a.user_id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())) then raise exception 'Admin required' using errcode='42501';end if;
 if op='queue' then return jsonb_build_object('state',elixir_editorial.ai_dispatch101((args->>'item')::uuid));end if;
 select * into settings from elixir_editorial.ai_settings101 for update;
 select coalesce(sum(units),0) into used from elixir_editorial.ai_jobs101 where created>=start_at;
 if op='switch' then
  update elixir_editorial.ai_settings101 set enabled=(args->>'enabled')::boolean returning * into settings;
  if not settings.enabled then update elixir_editorial.ai_jobs101 set state='cancelled',ticket=null,units=0 where state='waiting';end if;
 elsif op='calibrate' then
  if (args->>'total')::numeric not between 0 and 10000 or args->>'total' is null then raise exception 'Invalid total';end if;
  if exists(select from elixir_editorial.ai_jobs101 where state in ('waiting','running') and created>now()-interval '3 minutes') then raise exception 'Busy';end if;
  update elixir_editorial.ai_settings101 set baseline_day=today,baseline_extra=greatest(0,(args->>'total')::numeric-used) returning * into settings;
 elsif op is distinct from 'status' then raise exception 'Invalid operation';end if;
 adjustment:=case when settings.baseline_day=today then settings.baseline_extra else 0 end;
 return jsonb_build_object('day',today,'reset',start_at+interval '24 hours','now',now(),'enabled',settings.enabled,'extra',adjustment,
 'daily',(select jsonb_build_object('used',coalesce(sum(units),0),'calls',count(*) filter(where units>0),'ready',count(*) filter(where state='ready'),
 'reserved',count(*) filter(where not measured and units>0),'quota',coalesce(bool_or(state='quota'),false),
 'busy',coalesce(bool_or(state in ('running','waiting') and created>now()-interval '3 minutes'),false),
 'errors',count(*) filter(where state in ('failed','timeout','review') or (state in ('waiting','running') and created<=now()-interval '3 minutes')))
 from elixir_editorial.ai_jobs101 where created>=start_at),
 'proposals',(select coalesce(jsonb_object_agg(c.id,jsonb_build_object('version',c.changed,'state',j.state,'data',j.proposal,'flags',j.flags)),'{}'::jsonb)
 from elixir_editorial.ai_candidates101 c left join lateral
 (select * from elixir_editorial.ai_jobs101 a where a.item=c.id and a.version=c.changed and a.state<>'cancelled' order by a.created desc limit 1) j on true));
end $$;
revoke all on function elixir_internal101.editor101(text,uuid,jsonb) from public;
grant execute on function elixir_internal101.editor101(text,uuid,jsonb) to anon,authenticated;
create function public.elixir_editor101(op text,secret uuid default null,args jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select elixir_internal101.editor101(op,secret,args)$$;
revoke all on function public.elixir_editor101(text,uuid,jsonb) from public;
grant execute on function public.elixir_editor101(text,uuid,jsonb) to anon,authenticated;

select cron.schedule('elixir-editor101','*/2 * * * *','select elixir_editorial.ai_dispatch101(null)');
select cron.schedule('elixir-editor101-retention','15 0 * * *',$job$
 delete from elixir_editorial.ai_jobs101 where created<now()-interval '30 days';
 update elixir_editorial.ai_jobs101 j set proposal=null where proposal is not null and not exists(select from elixir_editorial.ai_candidates101 c where c.id=j.item and c.changed=j.version);
$job$);
