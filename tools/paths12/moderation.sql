create function elixir_directory_internal.hidden12(p uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select kind='ban' and until_at is not null and status='issued'
 from elixir_directory_internal.cases10 where person=p and kind in ('ban','lift','suspend') order by created desc,id desc limit 1),false)
$$;
revoke all on function elixir_directory_internal.hidden12(uuid) from public;
grant execute on function elixir_directory_internal.hidden12(uuid) to anon,authenticated;
create policy hide_preliminary12 on public.elixir_posts as restrictive for select to authenticated,anon
 using (owner_id=auth.uid() or not elixir_directory_internal.hidden12(owner_id));
CREATE OR REPLACE FUNCTION elixir_internal101.elixir_rights10(op text, args jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=elixir_directory_internal.active83(); p uuid:=me; adm boolean;
 txt text:=trim(coalesce(args->>'text','')); k text:=args->>'kind'; d int;
 c elixir_directory_internal.cases10%rowtype; perm elixir_directory_internal.permissions97%rowtype;
 stage12 text:='active'; current12 elixir_directory_internal.cases10%rowtype;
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
 select * into current12 from elixir_directory_internal.cases10 where person=p and kind in ('warning','suspend','ban','lift') order by created desc,id desc limit 1;
 if current12.status='issued' then
  stage12:=case when current12.kind='warning' then 'warning'
    when current12.kind='suspend' and current12.until_at>now() then 'suspend'
    when current12.kind='ban' and current12.until_at is not null then 'preliminary'
    when current12.kind='ban' then 'legacy' else 'active' end;
 end if;
 if op in ('rule','appeal','privacy','decide') and length(txt) not between 5 and 700 then raise exception 'text';end if;
 if op='accept' then
  if args->>'privacy' is distinct from '10.0' or args->>'terms' is distinct from '10.0' then raise exception 'edition';end if;
  insert into elixir_directory_internal.receipts10(person) values(me) on conflict do nothing;
 elsif op='rule' then
  if k is null or k not in ('warning','suspend','ban','lift') or (args->>'last')::uuid is distinct from lastid then raise exception 'refresh';end if;
  if (args->>'revision12')::uuid is distinct from current12.id or not (
    (stage12='active' and k='warning') or (stage12='warning' and k='suspend')
    or (stage12='suspend' and k='ban') or (stage12<>'active' and k='lift'))
    or (k<>'lift' and exists(select from elixir_directory_internal.cases10 where person=p and kind='appeal' and status='open'))
    then raise sqlstate 'PT409';end if;
  if k='ban' then d:=7;end if;
  if k='suspend' then
   d:=(args->>'days')::int;
   if d is null or d not in (1,3,7,30) then raise exception 'duration';end if;
  end if;
  insert into elixir_directory_internal.cases10(person,kind,body,actor,status,until_at) values(p,k,txt,me,'issued',now()+d*interval '24 hours');
 elsif op in ('appeal','privacy','delete') then
  if adm or (op='delete' and args->>'confirm' is distinct from 'حذف') then raise insufficient_privilege;end if;
  if op='appeal' then
   if stage12='preliminary' and args->>'related' is not null and
     (now()>=current12.until_at or (args->>'related')::uuid<>current12.id) then raise sqlstate 'PT409';end if;
   if exists(select from elixir_directory_internal.cases10 where person=me and kind='appeal' and status='open') then raise sqlstate 'PT409';end if;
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
    if c.related=lastid and c.related=current12.id then insert into elixir_directory_internal.cases10(person,kind,body,actor,status) values(p,'lift',txt,me,'issued');end if;
   end if;
  end if;
  update elixir_directory_internal.cases10 set status=case when not ok then 'rejected' when kind='delete' then 'ready' else 'accepted' end,response=txt,reviewer=me,decided=now() where id=c.id;
 elsif op='prepare_erase' then
  -- Member-initiated deletion remains separate. Never accepts an admin target.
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
 (select * from elixir_directory_internal.cases10 where person=p order by (status in ('open','ready') or id=lastid or id=current12.id) desc nulls last,created desc limit 60) t;
 return jsonb_build_object('stage12',stage12,'revision12',current12.id,
 'deadline12',case when stage12='preliminary' then current12.until_at end,
 'canAppeal12',stage12<>'preliminary' or now()<current12.until_at,
 'finalEnabled',false,'agreed',(select agreed from elixir_directory_internal.receipts10 where person=p and edition='10.0'),'admin',exists(select from public.elixir_admins where user_id=p),
 'items',items,'limited',elixir_directory_internal.limited10(p),'last',lastid,'rev',coalesce(perm.rev,0),'blocked',coalesce(perm.blocked,'{}'::text[]));
end $function$;
CREATE OR REPLACE FUNCTION elixir_directory_internal.directory83(q text, skip integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=elixir_directory_internal.active83(); manager boolean; term text:=lower(left(btrim(coalesce(q,'')),60)); result jsonb;
begin
 if me is null then raise insufficient_privilege; end if;
 manager:=exists(select from public.elixir_admins where user_id=me);
 with people as (
  select u.id,u.created_at,u.id=me as own,coalesce(u.raw_user_meta_data->>'elixir_visibility','members')<>'members' as secret,u.raw_user_meta_data as meta
  from auth.users u where (manager or u.id=me or not elixir_directory_internal.hidden12(u.id)) and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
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
end $function$;
CREATE OR REPLACE FUNCTION elixir_internal101.elixir_match84(op text DEFAULT 'load'::text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 me uuid:=elixir_directory_internal.active83();
 t timestamp:=now() at time zone 'Asia/Damascus';
 d date; a timestamp; b timestamp; zone text; win jsonb; results jsonb;
begin
 if me is null then raise insufficient_privilege; end if;
 if payload is null or jsonb_typeof(payload)<>'object' or length(payload::text)>12000 then raise exception 'invalid'; end if;
 if op='save' then
  if jsonb_typeof(payload->'hours') is distinct from 'array' or jsonb_array_length(payload->'hours')>28
    or jsonb_typeof(payload->'off') is distinct from 'array' or jsonb_array_length(payload->'off')>60
    or length(payload->>'areas')>220 or length(payload->>'terms')>220
    or coalesce(payload->>'kind','') not in ('all','job','shift')
    or (payload->>'listed'='true' and (length(trim(coalesce(payload->>'areas','')))<2 or jsonb_array_length(payload->'hours')=0))
  then raise exception 'invalid preferences'; end if;
  for win in select value from jsonb_array_elements(payload->'hours') loop
   if coalesce(win->>'day','') !~ '^[0-6]$' or coalesce(win->>'start','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    or coalesce(win->>'end','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or win->>'start'>=win->>'end' then raise exception 'invalid hours'; end if;
  end loop;
  insert into elixir_jobs_private.preferences84(person,prefs) values(me,payload)
  on conflict(person) do update set prefs=excluded.prefs,updated=now();
 elsif op='read' then
  update elixir_jobs_private.preferences84 p set seen=array(
    select distinct x from unnest(p.seen||array(select value::uuid from jsonb_array_elements_text(payload->'ids'))) x
    where exists(select from elixir_editorial.items i where i.id=x and i.expires>=t::date)
    or exists(select from public.elixir_posts j where j.id=x and j.status='approved') limit 1000)
  where person=me;
 elsif op='find' then
  d:=(payload->>'date')::date; zone:=lower(trim(payload->>'area'));
  a:=d+(payload->>'start')::time; b:=d+(payload->>'end')::time;
  if a is null or b is null or a<t or b<=a or d>t::date+180 or coalesce(length(zone),0) not between 2 and 90 then raise exception 'invalid search'; end if;
  select coalesce(jsonb_agg(x),'[]') into results from (
   select p.person id,left(u.raw_user_meta_data->>'display_name',80) as name
   from elixir_jobs_private.preferences84 p join auth.users u on u.id=p.person
   where p.person<>me and p.prefs->>'listed'='true' and u.deleted_at is null and u.email_confirmed_at is not null
   and not elixir_directory_internal.hidden12(u.id) and (u.banned_until is null or u.banned_until<=now()) and coalesce(u.raw_user_meta_data->>'elixir_visibility','members')='members'
   and u.raw_user_meta_data->>'display_name' not like '%@%'
   and not exists(select from elixir_directory_internal.blocks757 where (owner_id=me and peer=p.person) or (owner_id=p.person and peer=me))
   and position(zone in lower(p.prefs->>'areas'))>0 and not ((p.prefs->'off') ? d::text)
   and exists(select from jsonb_array_elements(p.prefs->'hours') w where w->>'day'=extract(dow from d)::int::text
      and w->>'start'<=to_char(a,'HH24:MI') and w->>'end'>=to_char(b,'HH24:MI'))
   and not exists(select from elixir_jobs_private.applications ap join elixir_jobs_private.slots s on s.job=ap.job
    where ap.person=p.person and ap.stage='accepted' and ap.confirmed_at is not null and ap.cancelled_at is null
    and s.starts < (b at time zone 'Asia/Damascus') and s.ends > (a at time zone 'Asia/Damascus'))
   order by p.updated desc limit 40) x;
  return results;
 elsif op is distinct from 'load' then raise exception 'invalid operation'; end if;
 return jsonb_build_object('today',t::date,
 'prefs',(select prefs from elixir_jobs_private.preferences84 where person=me),
 'seen',(select seen from elixir_jobs_private.preferences84 where person=me),
 'offers',(select coalesce(jsonb_agg(x),'[]') from (
 select i.id,i.entry->>'kind' kind,i.entry->>'title' title,i.entry->>'area' area,
 i.entry->>'summary' body,i.expires,i.entry->>'closing' closing,null::timestamp as starts,null::timestamp as ends,false as internal,i.added stamp
 from elixir_editorial.items i where i.stage='published' and i.entry->>'kind' in ('job','shift') and i.expires>=t::date
 and coalesce(nullif(i.entry->>'closing',''),'9999-12-31')>=t::date::text
 union all
 select j.id,case when j.route_code='shift' then 'shift' else 'job' end,left(split_part(j.body,E'\n',1),145),split_part(j.body,E'\n',3),j.body,
 null,null,s.starts at time zone 'Asia/Damascus',s.ends at time zone 'Asia/Damascus',true,j.created_at
 from public.elixir_posts j left join elixir_jobs_private.slots s on s.job=j.id
 where not elixir_directory_internal.hidden12(j.owner_id) and j.status='approved' and j.owner_id<>me and j.route_code in ('shift','full_time','part_time','internship')
 and (s.starts>now() or (s.starts is null and j.created_at>=now()-interval '14 days'))
 and not exists(select from elixir_jobs_private.applications ap where ap.job=j.id and ap.stage='accepted' and ap.cancelled_at is null)
 and not exists(select from elixir_directory_internal.blocks757 where (owner_id=me and peer=j.owner_id) or (peer=me and owner_id=j.owner_id))
 order by stamp desc limit 500) x),
 'busy',(select coalesce(jsonb_agg(jsonb_build_array(s.starts at time zone 'Asia/Damascus',s.ends at time zone 'Asia/Damascus')),'[]')
 from elixir_jobs_private.applications ap join elixir_jobs_private.slots s on s.job=ap.job
 where ap.person=me and ap.stage='accepted' and ap.confirmed_at is not null and ap.cancelled_at is null and s.ends>now()));
end $function$;
