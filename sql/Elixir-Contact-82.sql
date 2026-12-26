-- Elixir 8.1 | رقم التواصل في الإعلانات. نفّذه بعد Elixir-Collector-81.sql. يمكن تكرار تنفيذه.
--  * الرقم في حقل مستقل، للوظائف والورديات والاستثمار والدورات فقط. يراه الأعضاء بعد نشر الإعلان.
--  * تستطيع الإدارة تعديل الإعلان المنشور مباشرة، ومن ذلك إضافة الرقم أو حذفه.
--  * المسودات التي جُمعت دون رقم يُضاف إليها عند الجمع التالي إذا بقي منشورها ظاهراً في القناة.
begin;
do $$ begin
 if to_regprocedure('elixir_editorial.collect81(text,text,jsonb)') is null then raise exception 'Run Elixir-Collector-81.sql first'; end if;
end $$;
CREATE OR REPLACE FUNCTION elixir_editorial.load_batch(batch jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare d jsonb; k text; u text; tel text; skey text; deadline date; posted date; total integer:=0; today date:=(now() at time zone 'Asia/Damascus')::date;
begin
 if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch)>100 then raise exception 'Invalid batch';end if;
 for d in select value from jsonb_array_elements(batch) loop
  k:=d->>'kind';u:=trim(d->>'url');deadline:=(d->>'until')::date;posted:=nullif(d->>'date','')::date;
  tel:=case when k in ('job','shift','investment','course') then nullif(trim(d->>'phone'),'') end;
  skey:=regexp_replace(split_part(split_part(u,'#',1),'?utm_',1),'/+$','');
  if deadline<today then continue;end if;
  if k is null or k not in ('job','shift','investment','org','science','course','news','research')
   or u is null or u !~ '^https://[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}/[^[:space:]<>]*$' or length(u)>1600
   or length(trim(coalesce(d->>'title',''))) not between 4 and 145
   or length(coalesce(d->>'area',''))>90 or length(trim(coalesce(d->>'summary',''))) not between 8 and 800
   or concat(d->>'title',' ',d->>'summary',' ',d->>'area') ~ '(@|[0-9٠-٩]{8}|https?://)'
   or tel !~ '^[+][1-9][0-9]{7,14}$'
   or deadline is null or deadline>today+366 or posted>today or posted>deadline
   or (k in ('job','shift') and (posted is null or deadline>posted+14))
  then raise exception 'Invalid content or dates';end if;
  insert into elixir_editorial.items(entry,source_key,expires,fingerprint)
  values(jsonb_build_object('kind',k,'url',u,'title',trim(d->>'title'),'area',coalesce(d->>'area',''),'summary',trim(d->>'summary'),'date',posted,'until',deadline)||case when tel is null then '{}'::jsonb else jsonb_build_object('phone',tel) end,
  skey,deadline,
  lower(regexp_replace(concat(k,d->>'title',d->>'area',posted::text),'[[:space:][:punct:]]','','g')))
  on conflict do nothing;
  if found then total:=total+1;
  elsif tel is not null then
   -- مسودة جُمعت سابقاً دون رقم: نضيفه ما لم تكن الإدارة قد عدّلته.
   update elixir_editorial.items set entry=entry||jsonb_build_object('phone',tel),changed=clock_timestamp()
    where source_key=skey and stage='pending' and not entry ? 'phone';
  end if;
 end loop;
 return total;
end $function$;
revoke all on function elixir_editorial.load_batch(jsonb) from public,anon,authenticated;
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
  select jsonb_agg(i.entry||jsonb_build_object('id',i.id,'flags',(select coalesce(jsonb_agg(verb),'[]') from elixir_editorial.actions a where a.item=i.id and person=me)) order by changed desc) into ans
   from elixir_editorial.items i where stage='published' and expires>=today;
 else raise exception 'Invalid operation';end if;
 return jsonb_build_object('items',coalesce(ans,'[]'),'inserted',amount,'runs',logdata);
end $function$;
revoke all on function elixir_editorial.run(text,jsonb) from public,anon,authenticated;
grant execute on function elixir_editorial.run(text,jsonb) to authenticated;
commit;
select position('phone' in pg_get_functiondef('elixir_editorial.run(text,jsonb)'::regprocedure))>0 as contact_ready_must_be_true;
