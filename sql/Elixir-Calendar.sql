-- Elixir V6. Requires the V4 posts schema. Run as project owner.
begin;
do $$ begin
 if not exists(select from information_schema.columns where table_schema='public' and table_name='elixir_posts' and column_name='route_code') then
 raise exception 'Run Elixir-Sections.sql first in the correct Elixir project'; end if;
end $$;
create schema if not exists elixir_jobs_private;
revoke all on schema elixir_jobs_private from public,anon,authenticated;
grant usage on schema elixir_jobs_private to authenticated;
create table if not exists elixir_jobs_private.contacts(
 job uuid primary key references public.elixir_posts(id) on delete cascade,
 phone text not null check(phone ~ '^[+][1-9][0-9]{7,14}$')
);
create table if not exists elixir_jobs_private.bookmarks(
 person uuid references auth.users(id) on delete cascade,
 job uuid references public.elixir_posts(id) on delete cascade, primary key(person,job)
);
create table if not exists elixir_jobs_private.applications(
 id uuid primary key default gen_random_uuid(),
 job uuid not null references public.elixir_posts(id) on delete cascade,
 person uuid not null references auth.users(id) on delete cascade,
 applicant text not null check(length(trim(applicant)) between 1 and 80),
 phone text not null check(phone ~ '^[+][1-9][0-9]{7,14}$'),
 note text not null default '' check(length(note)<=600),
 stage text not null default 'pending' check(stage in ('pending','accepted','declined','withdrawn')),
 received boolean not null default false, seen boolean not null default true,
 created_at timestamptz not null default now(), unique(job,person)
);
create index if not exists elixir_app_person_idx on elixir_jobs_private.applications(person);
alter table elixir_jobs_private.contacts enable row level security;
alter table elixir_jobs_private.bookmarks enable row level security;
alter table elixir_jobs_private.applications enable row level security;
revoke all on all tables in schema elixir_jobs_private from public,anon,authenticated;
alter table elixir_jobs_private.applications
 add column if not exists decided_at timestamptz,
 add column if not exists confirmed_at timestamptz,
 add column if not exists cancelled_at timestamptz;
create table if not exists elixir_jobs_private.slots(
 job uuid primary key references public.elixir_posts(id) on delete cascade,
 batch uuid not null, starts timestamptz not null, ends timestamptz not null,
 check(ends>starts and isfinite(starts) and isfinite(ends))
);
alter table elixir_jobs_private.slots enable row level security;
revoke all on elixir_jobs_private.slots from public,anon,authenticated;
create unique index if not exists single_booking_v6 on elixir_jobs_private.applications(job) where confirmed_at is not null and stage='accepted';
create or replace function elixir_jobs_private.close_job() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status<>'approved' and old.status='approved' then
 update elixir_jobs_private.applications set stage='withdrawn',cancelled_at=now(),seen=false,received=false
 where job=new.id and stage in ('pending','accepted') and not exists(select from elixir_jobs_private.slots s where s.job=new.id and s.starts<=now());
 end if;
 return new;
end $$;
revoke all on function elixir_jobs_private.close_job() from public,anon,authenticated;
drop trigger if exists close_v6 on public.elixir_posts;
create trigger close_v6 after update of status on public.elixir_posts for each row execute function elixir_jobs_private.close_job();

-- Prevent older clients from publishing a job without a private contact.
drop policy if exists elixir_v5_jobs_rpc on public.elixir_posts;
create policy elixir_v5_jobs_rpc on public.elixir_posts as restrictive for insert to authenticated
 with check(route_code not in ('shift','full_time','part_time','internship'));

create or replace function elixir_jobs_private.dispatch(op text, args jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 slotrow elixir_jobs_private.slots%rowtype;
 times jsonb;item jsonb;st timestamptz;en timestamptz;batchid uuid:=gen_random_uuid();result jsonb:='[]';
 me uuid := auth.uid();
 jid uuid := (args->>'job')::uuid;
 aid uuid := (args->>'application')::uuid;
 tel text := args->>'phone';
 nm text;
 rec public.elixir_posts%rowtype;
 jobtypes text[] := array['shift','full_time','part_time','internship'];
begin
 select left(trim(u.raw_user_meta_data->>'display_name'),80) into nm from auth.users u
 where u.id=me and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now());
 if not found or me is null then raise exception 'confirmed user required'; end if;
 if op in ('publish','apply','contact') and (tel is null or tel !~ '^[+][1-9][0-9]{7,14}$' or (tel like '+963%' and tel !~ '^[+]9639[0-9]{8}$')) then raise exception 'invalid phone';end if;
 if op in ('publish','apply') and (coalesce(nm,'')='' or position('@' in nm)>0) then raise exception 'display name required';end if;
 if op='audit' then
  if not exists(select 1 from public.elixir_admins where user_id=me) then raise exception 'admin only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
   'id',p.id,'title',split_part(p.body,E'\n',1),'place',split_part(p.body,E'\n',2),'author',p.author,'kind',p.route_code,'status',p.status,
   'starts',s.starts,'ends',s.ends,'batch',s.batch,
   'rows',coalesce((select jsonb_agg(jsonb_build_object('name',a.applicant,'ref',left(a.person::text,8),'date',a.created_at,'stage',a.stage,'decided',a.decided_at,'confirmed',a.confirmed_at,'cancelled',a.cancelled_at) order by a.created_at desc) from elixir_jobs_private.applications a where a.job=p.id),'[]'::jsonb)
  ) order by p.created_at desc,s.starts) from public.elixir_posts p left join elixir_jobs_private.slots s on s.job=p.id where p.route_code=any(jobtypes)),'[]'::jsonb);
 end if;
 if op in ('accepted','declined','withdraw','confirm','cancel') then
 select a.job into jid from elixir_jobs_private.applications a join public.elixir_posts p on p.id=a.job
 where a.id=aid and ((op in ('withdraw','confirm') and a.person=me) or (op in ('accepted','declined','cancel') and p.owner_id=me));
 if not found then raise exception 'denied';end if;
 end if;
 if op in ('apply','accepted','declined','withdraw','confirm','cancel') then
 perform 1 from public.elixir_posts p where p.id=jid and p.status='approved' for update;
 if not found then raise exception 'job unavailable';end if;
 select * into slotrow from elixir_jobs_private.slots where job=jid;
 if slotrow.job is not null then
  if slotrow.starts<=now() and op<>'declined' then raise exception 'expired';end if;
  if op in ('apply','accepted') and exists(select from elixir_jobs_private.applications where job=jid and stage='accepted') then raise exception 'reserved';end if;
  if op in ('apply','confirm') then
   perform pg_advisory_xact_lock(601,hashtext(me::text));
   if exists(select from elixir_jobs_private.applications a join elixir_jobs_private.slots s on s.job=a.job
     where a.person=me and a.stage='accepted' and a.confirmed_at is not null and s.starts<slotrow.ends and s.ends>slotrow.starts)
    then raise exception 'overlap' using errcode='23P01';end if;
  end if;
 end if;
 end if;
 if op='confirm' then
  if slotrow.job is null then raise exception 'no schedule';end if;
  update elixir_jobs_private.applications set confirmed_at=now(),received=false,seen=true where id=aid and person=me and stage='accepted' and confirmed_at is null;
  if not found then raise exception 'cannot confirm';end if;
  update elixir_jobs_private.applications set stage='declined',decided_at=now(),seen=false,received=true where job=jid and stage='pending';
 elsif op='cancel' then
  update elixir_jobs_private.applications set stage='withdrawn',cancelled_at=now(),received=true,seen=false where id=aid and stage='accepted';
  if not found then raise exception 'cannot cancel';end if;
 elsif op='publish' then
  if not coalesce((args->>'route_code')=any(jobtypes),false) then raise exception 'invalid job type';end if;
  times:=coalesce(args->'slots','[]'::jsonb);
  if jsonb_array_length(times)>30 or (args->>'route_code'='shift' and jsonb_array_length(times)=0) then raise exception 'invalid count';end if;
  if jsonb_array_length(times)=0 then times:='[{}]'::jsonb;end if;
  for item in select value from jsonb_array_elements(times) loop
   if args->>'route_code'='shift' or item<>'{}'::jsonb then
    st:=(item->>'start')::timestamp at time zone 'Asia/Damascus';
    en:=(item->>'end')::timestamp at time zone 'Asia/Damascus';
    if st is null or en is null or st<=now() or en<=st or exists(select from elixir_jobs_private.slots where batch=batchid and starts=st and ends=en)
    then raise exception 'invalid times';end if;
   else st:=null;en:=null;end if;
   insert into public.elixir_posts(owner_id,author,body,route_code,status)
   values(me,nm,args->>'body',args->>'route_code','pending') returning * into rec;
   insert into elixir_jobs_private.contacts(job,phone) values(rec.id,tel);
   if st is not null then insert into elixir_jobs_private.slots values(rec.id,batchid,st,en);end if;
   result:=result||jsonb_build_array(jsonb_build_object('id',rec.id,'author',rec.author,'body',rec.body,'route_code',rec.route_code,'status',rec.status,'created_at',rec.created_at));
  end loop;
  return result;
 elsif op in ('save','apply','contact') then
  select * into rec from public.elixir_posts p where p.id=jid and p.route_code=any(jobtypes) and p.status='approved' for share;
  if not found then raise exception 'job unavailable';end if;
  if op='save' then
   insert into elixir_jobs_private.bookmarks(person,job) values(me,jid) on conflict do nothing;
  elsif op='contact' then
   if rec.owner_id<>me then raise exception 'owner required';end if;
   insert into elixir_jobs_private.contacts(job,phone) values(jid,tel) on conflict do nothing;
  else
   if rec.owner_id=me or not exists(select from elixir_jobs_private.contacts c where c.job=jid) then raise exception 'application unavailable';end if;
   insert into elixir_jobs_private.applications(job,person,applicant,phone,note)
   values(jid,me,nm,tel,coalesce(args->>'note',''));
  end if;
 elsif op='unsave' then
  delete from elixir_jobs_private.bookmarks b where b.person=me and b.job=jid;
 elsif op in ('accepted','declined') then
  update elixir_jobs_private.applications a set stage=op,decided_at=now(),received=true,seen=false
  from public.elixir_posts p where a.id=aid and a.job=p.id and p.owner_id=me and p.status='approved' and a.stage='pending';
  if not found then raise exception 'decision unavailable';end if;
 elsif op='withdraw' then
  update elixir_jobs_private.applications a set stage='withdrawn',cancelled_at=now(),received=false,seen=true
  where a.id=aid and a.person=me and a.stage in ('pending','accepted');
  if not found then raise exception 'withdrawal unavailable';end if;
 elsif op='read' then
  update elixir_jobs_private.applications a set received=true from public.elixir_posts p
   where a.id=aid and a.job=p.id and p.owner_id=me;
  update elixir_jobs_private.applications a set seen=true where a.id=aid and a.person=me;
 elsif op is distinct from 'list' then raise exception 'invalid operation';
 end if;
 return jsonb_build_object(
 'slots',coalesce((select jsonb_agg(jsonb_build_object('job',s.job,'starts',s.starts,'ends',s.ends,'batch',s.batch,
 'state',case when s.starts<=now() then 'past' when a.confirmed_at is not null then 'booked' when a.id is not null then 'held' else 'free' end) order by s.starts)
 from elixir_jobs_private.slots s join public.elixir_posts p on p.id=s.job left join elixir_jobs_private.applications a on a.job=s.job and a.stage='accepted'
 where p.status='approved' or p.owner_id=me),'[]'::jsonb),
 'saved',coalesce((select jsonb_agg(b.job) from elixir_jobs_private.bookmarks b where b.person=me),'[]'::jsonb),
 'mine',coalesce((select jsonb_agg(p.id) from public.elixir_posts p where p.owner_id=me and p.route_code=any(jobtypes)),'[]'::jsonb),
 'active',coalesce((select jsonb_agg(c.job) from elixir_jobs_private.contacts c join public.elixir_posts p on p.id=c.job where p.status='approved'),'[]'::jsonb),
 'requests',coalesce((select jsonb_agg(jsonb_build_object(
  'id',a.id,'job',a.job,'incoming',p.owner_id=me,'title',case when p.status='approved' or p.owner_id=me then split_part(p.body,E'\n',1) else 'فرصة غير متاحة' end,
  'place',case when p.status='approved' or p.owner_id=me then split_part(p.body,E'\n',2) end,'name',case when p.owner_id=me then a.applicant when p.status='approved' then p.author else '' end,'note',a.note,
  'stage',a.stage,'confirmed',a.confirmed_at,'decided',a.decided_at,'cancelled',a.cancelled_at,'date',a.created_at,'open',p.status='approved',
  'unread',case when p.owner_id=me then not a.received else not a.seen end,
  'phone',case when a.stage='accepted' and p.status='approved' then case when p.owner_id=me then a.phone else c.phone end end
 ) order by a.created_at desc)
 from elixir_jobs_private.applications a join public.elixir_posts p on p.id=a.job
 join elixir_jobs_private.contacts c on c.job=a.job where a.person=me or p.owner_id=me),'[]'::jsonb));
end $$;
revoke all on function elixir_jobs_private.dispatch(text,jsonb) from public,anon,authenticated;
grant execute on function elixir_jobs_private.dispatch(text,jsonb) to authenticated;
create or replace function public.elixir_jobs_v6(op text,args jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path=''
as $$ select elixir_jobs_private.dispatch(op,args) $$;
revoke all on function public.elixir_jobs_v6(text,jsonb) from public,anon,authenticated;
grant execute on function public.elixir_jobs_v6(text,jsonb) to authenticated;
drop function if exists public.elixir_jobs_v5(text,jsonb);
notify pgrst,'reload schema';
commit;
select has_function_privilege('authenticated','public.elixir_jobs_v6(text,jsonb)','execute') as member_access,
 has_function_privilege('anon','public.elixir_jobs_v6(text,jsonb)','execute') as guest_access;
