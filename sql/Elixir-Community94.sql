create table elixir_jobs_private.views94(
 post uuid references public.elixir_posts on delete cascade,viewer uuid references auth.users on delete cascade,primary key(post,viewer));
create table elixir_jobs_private.links94(
 sender uuid references auth.users on delete cascade,recipient uuid references auth.users on delete cascade,
 state text not null default 'pending',changed timestamptz not null default now(),check(sender<>recipient),primary key(sender,recipient));
create unique index link_pair94 on elixir_jobs_private.links94(least(sender,recipient),greatest(sender,recipient));
create table elixir_jobs_private.badges94(
 person uuid references auth.users on delete cascade,kind text check(kind in('identity','degree','founder')),claim text not null,
 state text not null,reason text,actor uuid,updated timestamptz not null default clock_timestamp(),primary key(person,kind));
create table elixir_jobs_private.cv94(
 application uuid primary key references elixir_jobs_private.applications on delete cascade,body text not null);
create table elixir_jobs_private.home94(person uuid primary key references auth.users on delete cascade,category text not null);
alter table elixir_jobs_private.views94 enable row level security;
alter table elixir_jobs_private.links94 enable row level security;
alter table elixir_jobs_private.badges94 enable row level security;
alter table elixir_jobs_private.cv94 enable row level security;
alter table elixir_jobs_private.home94 enable row level security;
revoke all on elixir_jobs_private.views94,elixir_jobs_private.links94,elixir_jobs_private.badges94,elixir_jobs_private.cv94,elixir_jobs_private.home94 from public,anon,authenticated;

create function elixir_jobs_private.visible94(a uuid,b uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from auth.users u where u.id=b and b<>a and u.deleted_at is null and u.email_confirmed_at is not null
 and (u.banned_until is null or u.banned_until<=now()) and coalesce(u.raw_user_meta_data->>'elixir_visibility','members')='members'
 and not exists(select from elixir_directory_internal.blocks757 where (owner_id=a and peer=b) or (owner_id=b and peer=a)))
$$;
revoke all on function elixir_jobs_private.visible94(uuid,uuid) from public,anon,authenticated;

create function public.elixir_community94(op text,args jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=elixir_directory_internal.active83(); target uuid:=(args->>'id')::uuid; k text:=args->>'kind'; val text:=trim(args->>'value');
 result jsonb; admin94 boolean; item uuid; who text;
begin
 if me is null then raise insufficient_privilege;end if;
 if jsonb_typeof(args) is distinct from 'object' or length(args::text)>26000 then raise exception 'invalid';end if;
 admin94:=exists(select from public.elixir_admins where user_id=me);
 if op='views' then
  insert into elixir_jobs_private.views94 select p.id,me from public.elixir_posts p where p.id in
    (select value::uuid from jsonb_array_elements_text(args->'ids') limit 100) and p.owner_id<>me and p.status='approved'
    and not exists(select from elixir_directory_internal.blocks757 where (owner_id=me and peer=p.owner_id) or (owner_id=p.owner_id and peer=me))
    on conflict do nothing;
  return 'true';
 elsif op='posts' then
  return (select coalesce(jsonb_agg(x),'[]') from (select p.id,p.route_code,p.status,p.created_at,p.body,
   (select count(*) from elixir_jobs_private.views94 where post=p.id) views,
   (select count(distinct person) from elixir_jobs_private.applications where job=p.id) applicants
   from public.elixir_posts p where p.owner_id=me order by p.created_at desc) x);
 elsif op='apply' then
  if coalesce(length(val),0) not between 10 and 12000 or val ~* '(@|https?:|[0-9٠-٩]{7})' then raise exception 'invalid cv';end if;
  result:=public.elixir_jobs_v6('apply',args-'value');
  select id into strict item from elixir_jobs_private.applications where job=(args->>'job')::uuid and person=me;
  insert into elixir_jobs_private.cv94 values(item,val);
  return result;
 elsif op='cv' then
  select to_jsonb(c.body) into result from elixir_jobs_private.cv94 c join elixir_jobs_private.applications a on a.id=c.application
   join public.elixir_posts p on p.id=a.job where c.application=target and (me=a.person or
   (me=p.owner_id and p.status='approved' and a.stage in ('pending','accepted') and not exists(select from elixir_directory_internal.blocks757 where
    (owner_id=me and peer=a.person) or (owner_id=a.person and peer=me))));
  return coalesce(result,'""');
 elsif op='home' then
  if k not in ('all','general','discussion','science','experience') then raise exception 'category';end if;
  insert into elixir_jobs_private.home94 values(me,k) on conflict(person) do update set category=k;
 elsif op='connect' then
  if not elixir_jobs_private.visible94(me,target) or not elixir_jobs_private.visible94(target,me) then raise insufficient_privilege;end if;
  insert into elixir_jobs_private.links94(sender,recipient) values(me,target) on conflict do nothing;
  if not found then raise exception 'exists' using errcode='PT409';end if;
 elsif op='accept' then
  update elixir_jobs_private.links94 set state='connected',changed=now() where sender=target and recipient=me and state='pending'
    and elixir_jobs_private.visible94(me,target) and elixir_jobs_private.visible94(target,me);
  if not found then raise exception 'invalid request';end if;
 elsif op='remove' then
  delete from elixir_jobs_private.links94 where ((sender=me and recipient=target) or (sender=target and recipient=me)) and state=k;
  if not found then raise exception 'changed';end if;
 elsif op='request' then
  if k not in ('identity','degree') or coalesce(length(val),0) not between 3 and 160 then raise exception 'invalid';end if;
  insert into elixir_jobs_private.badges94 as b(person,kind,claim,state) values(me,k,val,'pending')
  on conflict(person,kind) do update set claim=val,state='pending',reason=null,actor=null,updated=clock_timestamp()
  where b.state in ('rejected','revoked');
  if not found then raise exception 'duplicate';end if;
 elsif op in ('review','founder','queue') then
  if not admin94 then raise insufficient_privilege;end if;
  if op='founder' then
   if val not in ('approved','revoked') or not exists(select from auth.users where id=target and deleted_at is null and email_confirmed_at is not null) then raise exception 'invalid';end if;
   insert into elixir_jobs_private.badges94(person,kind,claim,state,actor) values(target,'founder','عضو مؤسس',val,me)
    on conflict(person,kind) do update set state=val,actor=me,updated=clock_timestamp();
  elsif op='review' then
   if target=me or k not in ('identity','degree') or val not in ('approved','rejected','revoked') or coalesce(length(trim(args->>'reason')),0) not between 3 and 300 then raise exception 'invalid';end if;
   update elixir_jobs_private.badges94 set state=val,actor=me,reason=trim(args->>'reason'),updated=clock_timestamp()
    where person=target and kind=k and updated=(args->>'updated')::timestamptz and state=case when val='revoked' then 'approved' else 'pending' end;
   if not found then raise exception 'changed';end if;
  end if;
  return (select coalesce(jsonb_agg(b order by updated desc),'[]') from elixir_jobs_private.badges94 b);
 elsif op='badges' then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',person,'kind',kind)),'[]') from elixir_jobs_private.badges94
   where state='approved' and person in (select value::uuid from jsonb_array_elements_text(args->'ids') limit 100) and elixir_jobs_private.visible94(me,person));
 elsif op is distinct from 'load' then raise exception 'invalid operation';end if;
 return jsonb_build_object('home',(select category from elixir_jobs_private.home94 where person=me),
 'badges',(select coalesce(jsonb_agg(to_jsonb(b)-'actor'),'[]') from elixir_jobs_private.badges94 b where person=me),
 'links',(select coalesce(jsonb_agg(x),'[]') from (select u.id,l.state,l.recipient=me incoming,l.changed,
   case when elixir_jobs_private.visible94(me,u.id) and position('@' in u.raw_user_meta_data->>'display_name')=0 then left(u.raw_user_meta_data->>'display_name',80) end as name
   from elixir_jobs_private.links94 l join auth.users u on u.id=case when l.sender=me then l.recipient else l.sender end
   where me in (l.sender,l.recipient) order by l.changed desc)x));
end $$;
revoke all on function public.elixir_community94(text,jsonb) from public,anon;
grant execute on function public.elixir_community94(text,jsonb) to authenticated;
notify pgrst,'reload schema';

-- A review is bound to the identity and qualifications presented at review.
create function elixir_jobs_private.reset94() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update elixir_jobs_private.badges94 set state='revoked',actor=null,updated=clock_timestamp(),reason='تغيّرت بيانات الملف. يرجى إعادة التحقق.'
 where person=new.id and kind in ('identity','degree') and state in ('pending','approved') and
  (old.raw_user_meta_data->>'display_name' is distinct from new.raw_user_meta_data->>'display_name' or
   (kind='degree' and exists(select from unnest(array['degree','university','year','studies']) k
   where old.raw_user_meta_data->'elixir_profile75'->k is distinct from new.raw_user_meta_data->'elixir_profile75'->k)));
 return new;
end $$;
revoke all on function elixir_jobs_private.reset94() from public,anon,authenticated;
create trigger profile_check94 after update of raw_user_meta_data on auth.users for each row
when(old.raw_user_meta_data is distinct from new.raw_user_meta_data) execute function elixir_jobs_private.reset94();
