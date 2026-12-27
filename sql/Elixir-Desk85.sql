-- Isolated review workspace. No changes to permissions, publication or member records.
create table elixir_editorial.desk85 (
  ref uuid not null, rev int not null, origin text not null,
  author uuid not null, logged timestamptz not null default now(),
  state text not null, reason text not null, note text not null, due date,
  draft jsonb, primary key(ref,rev)
);
alter table elixir_editorial.desk85 enable row level security;
revoke all on elixir_editorial.desk85 from public, anon, authenticated;
create function public.elixir_desk85(op text default 'read', data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=elixir_directory_internal.active83(); day0 date:=(now() at time zone 'Asia/Damascus')::date;
 key85 uuid; v int; src text:=data->>'origin'; st text:=data->>'state';
 r text:=trim(coalesce(data->>'reason','')); n text:=trim(coalesce(data->>'note',''));
 dt date; draft85 jsonb; out85 jsonb;
begin
 if me is null or not exists(select from public.elixir_admins where user_id=me) then raise insufficient_privilege; end if;
 if op='record' then
   if length(data::text)>18000 or src is null or src not in ('external','member','draft','role')
     or st is null or st not in ('draft','pending','approved','deferred','rejected')
     or length(r)>500 or length(n)>1000 or (st in ('deferred','rejected') and length(r)<3)
     then raise exception 'invalid';end if;
   key85:=coalesce((data->>'ref')::uuid,gen_random_uuid());
   if st='deferred' then
    dt:=nullif(data->>'due','')::date;
    if dt is null or dt<day0 then raise exception 'date';end if;
   end if;
   if src='external' and not exists(select from elixir_editorial.items where id=key85) then raise exception 'item';end if;
   if src='member' and not exists(select from public.elixir_posts where id=key85) then raise exception 'post';end if;
   if src='role' and (not exists(select from auth.users where id=key85 and deleted_at is null) or length(n)<3) then raise exception 'role'; end if;
   if src='draft' then
    draft85:=data->'draft';
    if coalesce(length(trim(draft85->>'title')),0) not between 4 and 145
       or coalesce(length(trim(draft85->>'summary')),0) not between 8 and 800
       or coalesce(draft85->>'url','') !~ '^https://[a-zA-Z0-9.-]+[.][a-zA-Z]+(/|$)'
       or length(draft85->>'url')>1600 then raise exception 'draft';end if;
   end if;
   select coalesce(max(rev),0) into v from elixir_editorial.desk85 where ref=key85;
   if v is distinct from (data->>'rev')::int or exists(select from elixir_editorial.desk85 where ref=key85 and origin<>src)
     then raise exception 'conflict' using errcode='PT409';end if;
   insert into elixir_editorial.desk85(ref,rev,origin,author,state,reason,note,due,draft)
    values(key85,v+1,src,me,st,r,n,dt,draft85);
   return jsonb_build_object('ref',key85,'rev',v+1);
 elsif op is distinct from 'read' then raise exception 'operation';end if;
 select jsonb_build_object(
 'today',day0,'at',now(),
 'people',(select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'name',case when coalesce(u.raw_user_meta_data->>'elixir_visibility','members')<>'members' then 'عضو خاص' else left(coalesce(nullif(u.raw_user_meta_data->>'display_name',''),'عضو'),80) end,
 'admin',a.user_id is not null,'active',u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()),'joined',u.created_at) order by u.created_at desc),'[]')
 from auth.users u left join public.elixir_admins a on a.user_id=u.id where u.deleted_at is null),
 'external',(select coalesce(jsonb_agg(jsonb_build_object('ref',id,'kind',entry->>'kind','title',entry->>'title','summary',entry->>'summary','area',entry->>'area','url',entry->>'url','at',added,'changed',changed,'until',expires,'state',case when stage='published' and expires<day0 then 'expired' else stage end) order by added desc),'[]') from elixir_editorial.items),
 'members',(select coalesce(jsonb_agg(jsonb_build_object('ref',id,'kind',route_code,'title',left(split_part(body,E'\n',1),145),'summary',body,'at',created_at,'state',case when status='approved' then 'published' else status end) order by created_at desc),'[]') from public.elixir_posts),
 'events',(select coalesce(jsonb_agg(to_jsonb(d) order by logged desc,rev desc),'[]') from elixir_editorial.desk85 d),
 'cases',(select coalesce(jsonb_agg(jsonb_build_object('verb',verb,'state',decision,'at',created,'decided',decided,'ref',coalesce(post,item)) order by created desc),'[]') from elixir_editorial.cases75),
 'sources',(select count(*) from elixir_editorial.sources760 where active),
 'unread',(select count(*) from elixir_directory_internal.support764 where not staff and not seen),
 'alerts',(select coalesce(jsonb_agg(to_jsonb(p)),'[]') from elixir_editorial.pending75 p)
 ) into out85;
 return out85;
end $$;
revoke all on function public.elixir_desk85(text,jsonb) from public,anon;
grant execute on function public.elixir_desk85(text,jsonb) to authenticated;
notify pgrst,'reload schema';
