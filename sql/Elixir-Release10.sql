create table elixir_directory_internal.receipts10(person uuid primary key references auth.users(id) on delete cascade, edition text default '10.0', agreed timestamptz default now());
create table elixir_directory_internal.cases10(
 id uuid primary key default gen_random_uuid(),person uuid not null references auth.users(id) on delete cascade,
 kind text not null,body text not null,created timestamptz default clock_timestamp(),until_at timestamptz,
 actor uuid,related uuid,revision integer,status text default 'open',response text,reviewer uuid,decided timestamptz);
create index history10 on elixir_directory_internal.cases10(person,created desc);
create unique index pending10 on elixir_directory_internal.cases10(person,kind) where status in ('open','ready');
alter table elixir_directory_internal.receipts10 enable row level security;
alter table elixir_directory_internal.cases10 enable row level security;
revoke all on elixir_directory_internal.receipts10,elixir_directory_internal.cases10 from public,anon,authenticated;
create or replace function elixir_directory_internal.enforce760() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.raw_app_meta_data->>'provider'='email' and new.invited_at is null then
  if new.raw_user_meta_data->>'policy760'='10.0' and new.raw_user_meta_data->>'terms10'='10.0' then
   insert into elixir_directory_internal.receipts10(person) values(new.id);
  elsif new.raw_user_meta_data->>'policy760'='7.6' then
   insert into elixir_directory_internal.accept760(user_id,policy) values(new.id,'7.6');
  else raise exception 'acceptance required';end if;
 end if;
 return new;
end $$;
create function elixir_directory_internal.limited10(p uuid) returns boolean language sql stable set search_path='' as $$
 select coalesce((select kind='ban' or (kind='suspend' and until_at>now()) from elixir_directory_internal.cases10 where person=p and kind in ('ban','suspend','lift') order by created desc limit 1),false)
$$;
revoke all on function elixir_directory_internal.limited10(uuid) from public,anon,authenticated;
create or replace function elixir_directory_internal.guard97() returns trigger
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); capability text:=tg_argv[0]; restrictions text[];
begin
 if me is null then return new; end if;
 if elixir_directory_internal.limited10(me) and not exists(select from public.elixir_admins where user_id=me) then raise sqlstate 'EX097';end if;
 select blocked into restrictions from elixir_directory_internal.permissions97 where person=me order by rev desc limit 1;
 if restrictions is null then return new;end if;
 if capability='posts' then
  if new.route_code in ('shift','full_time','part_time','internship') then capability:='jobs'; end if;
 end if;
 if capability=any(restrictions) and not exists(select from public.elixir_admins where user_id=me)
 then raise sqlstate 'EX097' using message='member action restricted'; end if;
 return new;
end $$;

alter table elixir_directory_internal.cases10 add column reserved timestamptz;
create or replace function public.elixir_rights10(op text,args jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=elixir_directory_internal.active83(); p uuid:=me; adm boolean;
 txt text:=trim(coalesce(args->>'text','')); k text:=args->>'kind'; d int;
 c elixir_directory_internal.cases10%rowtype; perm elixir_directory_internal.permissions97%rowtype;
 lastid uuid; ok boolean; items jsonb;
begin
 if me is null or op is null or jsonb_typeof(args) is distinct from 'object' or length(args::text)>5000 then raise insufficient_privilege;end if;
 adm:=exists(select from public.elixir_admins where user_id=me);
 if op in ('queue','rule','decide','inspect') then
  if not adm then raise insufficient_privilege;end if;
  if op='queue' then return (select coalesce(jsonb_agg(to_jsonb(t) order by created),'[]') from elixir_directory_internal.cases10 t where status='open');end if;
  p:=(args->>'person')::uuid;
  if p=me or exists(select from public.elixir_admins where user_id=p) or not exists(select from auth.users where id=p and deleted_at is null) then raise insufficient_privilege;end if;
 end if;
 if op not in ('status','inspect') then perform pg_advisory_xact_lock(970,hashtext(p::text));end if;
 select * into perm from elixir_directory_internal.permissions97 where person=p order by rev desc limit 1;
 select id into lastid from elixir_directory_internal.cases10 where person=p and kind in ('suspend','ban','lift') order by created desc limit 1;
 if op in ('rule','appeal','privacy','decide') and length(txt) not between 5 and 700 then raise exception 'text';end if;
 if op='accept' then
  if args->>'privacy' is distinct from '10.0' or args->>'terms' is distinct from '10.0' then raise exception 'edition';end if;
  insert into elixir_directory_internal.receipts10(person) values(me) on conflict do nothing;
 elsif op='rule' then
  if k is null or k not in ('warning','suspend','ban','lift') or (args->>'last')::uuid is distinct from lastid then raise exception 'refresh';end if;
  if k='suspend' then
   d:=(args->>'days')::int;
   if d is null or d not in (1,3,7,30) then raise exception 'duration';end if;
  end if;
  insert into elixir_directory_internal.cases10(person,kind,body,actor,status,until_at) values(p,k,txt,me,'issued',now()+d*interval '1 day');
 elsif op in ('appeal','privacy','delete') then
  if adm or (op='delete' and args->>'confirm' is distinct from 'حذف') then raise insufficient_privilege;end if;
  if op='appeal' then
   if args->>'related' is not null then
    select * into c from elixir_directory_internal.cases10 where person=me and id=(args->>'related')::uuid and kind in ('warning','suspend','ban') and status='issued';
    if not found or (c.kind<>'warning' and c.id<>lastid) then raise exception 'decision';end if;
   elsif perm.rev is null or cardinality(perm.blocked)=0 or (args->>'rev')::integer is distinct from perm.rev then raise exception 'restriction';end if;
  end if;
  if (select count(*) from elixir_directory_internal.cases10 where person=me and kind=op and created>now()-interval '1 day')>=5 then raise sqlstate 'PT429';end if;
  insert into elixir_directory_internal.cases10(person,kind,body,actor,related,revision)
  values(me,op,case when op='delete' then 'طلب حذف الحساب' else txt end,me,c.id,case when op='appeal' and c.id is null then perm.rev end);
 elsif op='cancel' then
  update elixir_directory_internal.cases10 set status='cancelled',decided=now() where id=(args->>'id')::uuid and person=me and status in ('open','ready') and (reserved is null or reserved<now());
  if not found then raise exception 'refresh';end if;
 elsif op='decide' then
  select * into c from elixir_directory_internal.cases10 where person=p and id=(args->>'id')::uuid and status='open' for update;
  if not found or coalesce(args->>'decision','') not in ('accept','reject') then raise exception 'refresh';end if;
  ok:=args->>'decision'='accept';
  if ok and c.kind='appeal' then
   if c.revision is not null then
    if perm.rev is distinct from c.revision then raise exception 'revision';end if;
    perform public.elixir_permissions97(p,perm.rev,'{}'::text[],txt);
   else
    update elixir_directory_internal.cases10 set status='overturned' where id=c.related and person=p;
    if c.related=lastid then insert into elixir_directory_internal.cases10(person,kind,body,actor,status) values(p,'lift',txt,me,'issued');end if;
   end if;
  end if;
  update elixir_directory_internal.cases10 set status=case when not ok then 'rejected' when kind='delete' then 'ready' else 'accepted' end,response=txt,reviewer=me,decided=now() where id=c.id;
 elsif op='prepare_erase' then
  if adm or args->>'confirm' is distinct from 'حذف نهائي' then raise insufficient_privilege;end if;
  select * into c from elixir_directory_internal.cases10 where person=me and kind='delete' and id=(args->>'id')::uuid and status='ready' and (reserved is null or reserved<now()) for update;
  if not found or not exists(select from jsonb_array_elements(auth.jwt()->'amr') x where x->>'method'='password' and to_timestamp((x->>'timestamp')::double precision)>=greatest(now()-interval '3 minutes',date_trunc('second',c.decided))) then raise insufficient_privilege;end if;
  if exists(select from elixir_directory_internal.cases759 where (actor=me or target=me) and reviewed is null)
   or exists(select from elixir_editorial.cases75 t left join public.elixir_posts j on j.id=t.post where me in (t.person,j.owner_id) and t.decision='open')
   or exists(select from elixir_directory_internal.cases10 where person=me and status='open')
   or exists(select from elixir_jobs_private.relief87 where me in (host,worker) and state='accepted' and ends>now())
   or exists(select from elixir_jobs_private.applications a join public.elixir_posts j on j.id=a.job join elixir_jobs_private.slots s on s.job=j.id where me in (a.person,j.owner_id) and a.stage='accepted' and s.ends>now())
  then raise sqlstate 'PT409' using message='pending obligations';end if;
  update elixir_directory_internal.cases10 set reserved=clock_timestamp()+interval '60 seconds' where id=c.id;
  return jsonb_build_object('subject',me);
 elsif op not in ('status','inspect') then raise insufficient_privilege;
 end if;
 if op in ('decide','rule') then return '{"saved":true}';end if;
 select coalesce(jsonb_agg(to_jsonb(t)-'actor'-'reviewer'-'person' order by created desc),'[]') into items from
 (select * from elixir_directory_internal.cases10 where person=p order by (status in ('open','ready') or id=lastid) desc nulls last,created desc limit 60) t;
 return jsonb_build_object('agreed',(select agreed from elixir_directory_internal.receipts10 where person=p and edition='10.0'),'admin',exists(select from public.elixir_admins where user_id=p),
 'items',items,'limited',elixir_directory_internal.limited10(p),'last',lastid,'rev',coalesce(perm.rev,0),'blocked',coalesce(perm.blocked,'{}'::text[]));
end $$;
revoke all on function public.elixir_rights10(text,jsonb) from public,anon,authenticated;
grant execute on function public.elixir_rights10(text,jsonb) to authenticated;
