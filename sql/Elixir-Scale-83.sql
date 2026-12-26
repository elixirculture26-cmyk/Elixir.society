-- Elixir 8.2 | تخفيف الحمل على قاعدة البيانات. نفّذه قبل رفع الواجهة 8.2، وبعد Elixir-Contact-82.sql.
--  * إضافة فقط: لا يحذف شيئاً، وتبقى الواجهة السابقة تعمل بعده. يمكن تكرار تنفيذه.
--  * نبضة واحدة خفيفة بدلاً من ثلاثة طلبات متكررة لعدّ الرسائل والإشعارات.
--  * دليل الأعضاء على دفعات مع بحث في الخادم، والصور تُطلب وحدها.
--  * فهارس للاستعلامات المتكررة.
begin;
do $$ begin
 if to_regclass('elixir_directory_internal.dm757') is null or to_regprocedure('elixir_editorial.collect81(text,text,jsonb)') is null
  or position('phone' in pg_get_functiondef('elixir_editorial.run(text,jsonb)'::regprocedure))=0 then raise exception 'Run Elixir-Contact-82.sql first'; end if;
end $$;

create index if not exists elixir_posts_new83 on public.elixir_posts(created_at desc,id desc);
create index if not exists elixir_posts_route83 on public.elixir_posts(route_code,created_at desc,id desc);
create index if not exists elixir_posts_owner83 on public.elixir_posts(owner_id);
create index if not exists elixir_dm_unread83 on elixir_directory_internal.dm757(recipient) where not seen;
create index if not exists elixir_dm_sender83 on elixir_directory_internal.dm757(sender,recipient,id desc);
create index if not exists elixir_dm_recipient83 on elixir_directory_internal.dm757(recipient,sender,id desc);
create index if not exists elixir_support_owner83 on elixir_directory_internal.support764(owner_id,post,id desc);
create index if not exists elixir_items_shown83 on elixir_editorial.items(expires) where stage='published';

create or replace function elixir_directory_internal.active83() returns uuid
language sql stable security definer set search_path='' as $$
 select id from auth.users where id=auth.uid() and email_confirmed_at is not null and deleted_at is null and (banned_until is null or banned_until<=now())
$$;
revoke all on function elixir_directory_internal.active83() from public,anon,authenticated;

create or replace function elixir_directory_internal.pulse83() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=elixir_directory_internal.active83();
begin
 if me is null then raise insufficient_privilege; end if;
 return jsonb_build_object(
  'chat',(select count(*) from elixir_directory_internal.dm757 where recipient=me and not seen),
  'support',(select count(*) from elixir_directory_internal.support764 where owner_id=me and staff and not seen),
  'jobs',(select count(*) from elixir_jobs_private.applications a where a.person=me and not a.seen
     and exists(select from elixir_jobs_private.contacts c where c.job=a.job) and not exists(select from public.elixir_posts p where p.id=a.job and p.owner_id=me))
   +(select count(*) from public.elixir_posts p join elixir_jobs_private.contacts c on c.job=p.id join elixir_jobs_private.applications a on a.job=p.id where p.owner_id=me and not a.received));
end $$;

create or replace function elixir_directory_internal.directory83(q text, skip integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=elixir_directory_internal.active83(); manager boolean; term text:=lower(left(btrim(coalesce(q,'')),60)); result jsonb;
begin
 if me is null then raise insufficient_privilege; end if;
 manager:=exists(select from public.elixir_admins where user_id=me);
 with people as (
  select u.id,u.created_at,u.id=me as own,coalesce(u.raw_user_meta_data->>'elixir_visibility','members')<>'members' as secret,u.raw_user_meta_data as meta
  from auth.users u where u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 ), shown as (
  select id,created_at,own,secret,
   case when secret and not own then 'عضو خاص'
        when nullif(trim(meta->>'display_name'),'') is null or position('@' in (meta->>'display_name'))>0 or jsonb_typeof(meta->'display_name') is distinct from 'string' then 'عضو Elixir'
        else left(trim(meta->>'display_name'),80) end as display_name,
   case when secret and not own then '' else left(coalesce(meta->>'elixir_profession',''),80) end as profession,
   case when secret and not own then '' else left(coalesce(meta->>'elixir_city',''),60) end as city
  from people where own or manager or not secret
 ), matching as (
  select * from shown where term='' or position(term in lower(display_name||' '||profession||' '||city))>0
 ), page as (
  select * from matching order by own desc,created_at desc,id limit 20 offset greatest(0,coalesce(skip,0))
 )
 select jsonb_build_object('total',(select count(*) from matching),'rows',coalesce((select jsonb_agg(jsonb_build_object(
   'display_name',p.display_name,'profession',p.profession,'city',p.city,'is_me',p.own,'hidden',p.secret,
   'contact',case when not p.secret and not p.own then p.id end,
   'pictured',(p.own or not p.secret) and exists(select from elixir_directory_internal.photos756 f where f.owner_id=p.id)
  ) order by p.own desc,p.created_at desc,p.id) from page p),'[]'::jsonb)) into result;
 return result;
end $$;

create or replace function elixir_directory_internal.photos83(ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if elixir_directory_internal.active83() is null then raise insufficient_privilege; end if;
 if cardinality(ids)>20 then raise exception 'too many ids'; end if;
 return (select coalesce(jsonb_object_agg(f.owner_id,replace(encode(f.jpeg,'base64'),chr(10),'')),'{}'::jsonb)
  from elixir_directory_internal.photos756 f join auth.users u on u.id=f.owner_id
  where f.owner_id=any(ids) and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
   and coalesce(u.raw_user_meta_data->>'elixir_visibility','members')='members');
end $$;

revoke all on function elixir_directory_internal.pulse83(),elixir_directory_internal.directory83(text,integer),elixir_directory_internal.photos83(uuid[]) from public,anon,authenticated;
grant execute on function elixir_directory_internal.pulse83(),elixir_directory_internal.directory83(text,integer),elixir_directory_internal.photos83(uuid[]) to authenticated;
create or replace function public.elixir_pulse83() returns jsonb language sql stable security invoker set search_path='' as $$ select elixir_directory_internal.pulse83() $$;
create or replace function public.elixir_directory83(q text default '',skip integer default 0) returns jsonb language sql stable security invoker set search_path='' as $$ select elixir_directory_internal.directory83(q,skip) $$;
create or replace function public.elixir_photos83(ids uuid[]) returns jsonb language sql stable security invoker set search_path='' as $$ select elixir_directory_internal.photos83(ids) $$;
revoke all on function public.elixir_pulse83(),public.elixir_directory83(text,integer),public.elixir_photos83(uuid[]) from public,anon,authenticated;
grant execute on function public.elixir_pulse83(),public.elixir_directory83(text,integer),public.elixir_photos83(uuid[]) to authenticated;

CREATE OR REPLACE FUNCTION elixir_editorial.run(op text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); admin_ok boolean; target uuid:=(args->>'id')::uuid; today date:=(now() at time zone 'Asia/Damascus')::date; amount integer:=0; ans jsonb; logdata jsonb:='[]'; tel text:=trim(args->>'phone');
begin
 if me is null or not exists(select from auth.users where id=me and email_confirmed_at is not null and deleted_at is null and (banned_until is null or banned_until<=now())) then raise exception 'Login required';end if;
 admin_ok:=exists(select from public.elixir_admins where user_id=me);
 if op in ('review','edit','import','publish','archive','restore','resolve') then
  if not admin_ok then raise exception 'Admin required';end if;
  select coalesce(jsonb_agg(to_jsonb(z)),'[]') into logdata from (select distinct on (feed) feed,ran_at,added,skipped,result from elixir_editorial.runs order by feed,ran_at desc) z;
  if op='edit' then
   if length(trim(coalesce(args->>'title',''))) not between 4 and 145 or length(trim(coalesce(args->>'summary',''))) not between 8 and 800
      or concat(args->>'title',' ',args->>'summary') ~ '(@|[0-9٠-٩]{8}|https?://)' or (tel<>'' and tel !~ '^[+][1-9][0-9]{7,14}$') then raise exception 'invalid edit';end if;
   update elixir_editorial.items set entry=entry||jsonb_build_object('title',trim(args->>'title'),'summary',trim(args->>'summary'))
     ||case when tel is null or entry->>'kind' not in ('job','shift','investment','course') then '{}'::jsonb else jsonb_build_object('phone',tel) end,changed=clock_timestamp(),reviewer=me
   where id=target and stage in ('pending','published') and expires>=today and changed=(args->>'version')::timestamptz;
   if not found then raise exception 'Reload required';end if;
  elsif op='import' then amount:=elixir_editorial.load_batch(args->'batch');
  elsif op='resolve' then delete from elixir_editorial.actions where item=target and verb in ('report','claim');
  elsif op<>'review' then
   update elixir_editorial.items set stage=case op when 'publish' then 'published' when 'archive' then 'archived' else 'pending' end,changed=clock_timestamp(),reviewer=me
   where id=target and changed=(args->>'version')::timestamptz and expires>=today and
   ((op='publish' and stage='pending') or (op='archive' and stage<>'archived') or (op='restore' and stage='archived'));
   if not found then raise exception 'Reload required';end if;
  end if;
  select jsonb_agg(i.entry||jsonb_build_object('id',i.id,'stage',case when expires<today then 'expired' else stage end,'version',changed,'added',added,
   'reports',(select count(*) from elixir_editorial.actions a where a.item=i.id and verb='report'),
   'claims',(select coalesce(jsonb_agg(person),'[]') from elixir_editorial.actions a where a.item=i.id and verb='claim')) order by added desc,expires,i.id)
   into ans from elixir_editorial.items i where expires>=today-30;
 elsif op in ('list','save','unsave','claim','report') then
  if op='unsave' then delete from elixir_editorial.actions where person=me and item=target and verb='save';
  elsif op<>'list' then
   if not exists(select from elixir_editorial.items where id=target and stage='published' and expires>=today and (op<>'claim' or entry->>'kind' in ('job','shift','investment'))) then raise exception 'Not available';end if;
   insert into elixir_editorial.actions(item,person,verb) values(target,me,op) on conflict do nothing;
  end if;
  -- الواجهة الجديدة تطلب نتيجة الإجراء وحده بدلاً من إعادة إرسال كل المواد.
  if op<>'list' and coalesce((args->>'lean')::boolean,false) then
   return jsonb_build_object('items',null,'flags',(select coalesce(jsonb_agg(verb),'[]') from elixir_editorial.actions where item=target and person=me));
  end if;
  select jsonb_agg(i.entry||jsonb_build_object('id',i.id,'flags',(select coalesce(jsonb_agg(verb),'[]') from elixir_editorial.actions a where a.item=i.id and person=me)) order by changed desc) into ans
   from elixir_editorial.items i where stage='published' and expires>=today;
 else raise exception 'Invalid operation';end if;
 return jsonb_build_object('items',coalesce(ans,'[]'),'inserted',amount,'runs',logdata);
end $function$;
revoke all on function elixir_editorial.run(text,jsonb) from public,anon,authenticated;
grant execute on function elixir_editorial.run(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
select has_function_privilege('authenticated','public.elixir_pulse83()','execute') as members_must_be_true,
 has_function_privilege('anon','public.elixir_directory83(text,integer)','execute') as guests_must_be_false;
