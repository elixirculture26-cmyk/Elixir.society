-- Elixir V7. Run as project owner after V6.
begin;
do $$ begin
 if to_regprocedure('public.elixir_jobs_v6(text,jsonb)') is null then raise exception 'Install Elixir-Calendar.sql first';end if;
end $$;
create schema if not exists elixir_editorial;
revoke all on schema elixir_editorial from public,anon,authenticated;
grant usage on schema elixir_editorial to authenticated;
create table if not exists elixir_editorial.items(
 id uuid primary key default gen_random_uuid(),entry jsonb not null, source_key text unique not null,
 stage text not null default 'pending' check(stage in ('pending','published','archived')),
 added timestamptz not null default now(),changed timestamptz not null default now(), reviewer uuid,
 expires date not null, fingerprint text not null unique
);
create table if not exists elixir_editorial.actions(
 item uuid references elixir_editorial.items on delete cascade,person uuid references auth.users on delete cascade,
 verb text check(verb in ('save','report','claim')),created timestamptz not null default now(), primary key(item,person,verb)
);
alter table elixir_editorial.items enable row level security;
alter table elixir_editorial.actions enable row level security;
revoke all on all tables in schema elixir_editorial from public,anon,authenticated;
create table if not exists elixir_editorial.runs(ran_at timestamptz default clock_timestamp(),feed text,added integer,skipped integer,result text);
alter table elixir_editorial.runs enable row level security;
revoke all on elixir_editorial.runs from public,anon,authenticated;
create or replace function elixir_editorial.load_batch(batch jsonb) returns integer language plpgsql security invoker set search_path='' as $$
declare d jsonb; k text; u text; deadline date; posted date; total integer:=0; today date:=(now() at time zone 'Asia/Damascus')::date;
begin
 if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch)>100 then raise exception 'Invalid batch';end if;
 for d in select value from jsonb_array_elements(batch) loop
  k:=d->>'kind';u:=trim(d->>'url');deadline:=(d->>'until')::date;posted:=nullif(d->>'date','')::date;
  if deadline<today then continue;end if;
  if k is null or k not in ('job','shift','investment','org','science','course','news','research')
   or u is null or u !~ '^https://[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}/[^[:space:]<>]*$' or length(u)>1600
   or length(trim(coalesce(d->>'title',''))) not between 4 and 145
   or length(coalesce(d->>'area',''))>90 or length(trim(coalesce(d->>'summary',''))) not between 8 and 800
   or concat(d->>'title',' ',d->>'summary',' ',d->>'area') ~ '(@|[0-9٠-٩]{8}|https?://)'
   or deadline is null or deadline>today+366 or posted>today or posted>deadline
   or (k in ('job','shift') and (posted is null or deadline>posted+14))
  then raise exception 'Invalid content or dates';end if;
  insert into elixir_editorial.items(entry,source_key,expires,fingerprint)
  values(jsonb_build_object('kind',k,'url',u,'title',trim(d->>'title'),'area',coalesce(d->>'area',''),'summary',trim(d->>'summary'),'date',posted,'until',deadline),
  regexp_replace(split_part(split_part(u,'#',1),'?utm_',1),'/+$',''),deadline,
  lower(regexp_replace(concat(k,d->>'title',d->>'area',posted::text),'[[:space:][:punct:]]','','g')))
  on conflict do nothing;
  if found then total:=total+1;end if;
 end loop;
 return total;
end $$;
revoke all on function elixir_editorial.load_batch(jsonb) from public,anon,authenticated;
create or replace function elixir_editorial.run(op text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); admin_ok boolean; target uuid:=(args->>'id')::uuid; today date:=(now() at time zone 'Asia/Damascus')::date; amount integer:=0; ans jsonb; logdata jsonb:='[]';
begin
 if me is null or not exists(select from auth.users where id=me and email_confirmed_at is not null and deleted_at is null and (banned_until is null or banned_until<=now())) then raise exception 'Login required';end if;
 admin_ok:=exists(select from public.elixir_admins where user_id=me);
 if op in ('review','edit','import','publish','archive','restore','resolve') then
  if not admin_ok then raise exception 'Admin required';end if;
  select coalesce(jsonb_agg(to_jsonb(z)),'[]') into logdata from (select distinct on (feed) feed,ran_at,added,skipped,result from elixir_editorial.runs order by feed,ran_at desc) z;
  if op='edit' then
   if length(trim(coalesce(args->>'title',''))) not between 4 and 145 or length(trim(coalesce(args->>'summary',''))) not between 8 and 800
      or concat(args->>'title',' ',args->>'summary') ~ '(@|[0-9٠-٩]{8}|https?://)' then raise exception 'invalid edit';end if;
   update elixir_editorial.items set entry=entry||jsonb_build_object('title',trim(args->>'title'),'summary',trim(args->>'summary')),changed=clock_timestamp(),reviewer=me
   where id=target and stage='pending' and expires>=today and changed=(args->>'version')::timestamptz;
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
end $$;
revoke all on function elixir_editorial.run(text,jsonb) from public,anon,authenticated;
grant execute on function elixir_editorial.run(text,jsonb) to authenticated;
create or replace function public.elixir_content_v7(op text,args jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$select elixir_editorial.run(op,args)$$;
revoke all on function public.elixir_content_v7(text,jsonb) from public,anon,authenticated;
grant execute on function public.elixir_content_v7(text,jsonb) to authenticated;
select elixir_editorial.load_batch($seed$
[
{"kind":"job","title":"عمل جزئي لصيدلانيات في البرامكة","area":"دمشق · البرامكة","summary":"ست ساعات يومياً. يطلب المعلن خبرة خمس سنوات على الأقل في إدارة الصيدليات، ويفضّل السكن القريب. راجع المصدر للتأكد من استمرار الطلب.","url":"https://leshla.com/jobs/medical-jobs/pharmacists-wanted-for-pharmacy-6-hour-shifts-LL-810757/","date":"2026-12-19","until":"2027-01-02"},
{"kind":"shift","title":"دوام صباحي في صيدلية قيد التأسيس","area":"ريف دمشق · زملكا","summary":"إعلان لاستقطاب صيدلانية ذات خبرة عملية. لم يحدد الناشر ساعة البدء أو تاريخ أول وردية. تحقّق من الموعد قبل الاتفاق.","url":"https://leshla.com/jobs/medical-jobs/pharmacist-wanted-in-zamalka-LL-810549/","date":"2026-12-17","until":"2026-12-31"},
{"kind":"shift","title":"تغطية مؤقتة في صيدلية دعدوش","area":"دمشق · الشيخ محيي الدين","summary":"تغطية لمدة 16 يوماً من 11 صباحاً إلى 9 مساءً. تاريخ بداية التغطية غير محسوم، لذا يلزم التأكد من الأيام المتبقية.","url":"https://leshla.com/jobs/medical-jobs/pharmacist-job-at-dadoosh-pharmacy-damascus-LL-808872/","date":"2026-12-09","until":"2026-12-23"},
{"kind":"investment","title":"محل مجهز كصيدلية للبيع أو الإيجار","area":"دمشق · العدوي","summary":"يصف المعلن عقاراً بمساحة داخلية تبلغ 50 م² ووجيبة 40 م². يلزم التحقق من صفة العقار والترخيص وما يشمله العرض.","url":"https://www.dalelo.com/properties/commercial/sydly-mhl-tjry-llby-w-lyjr-dmshq-l-dwy-198314.html","date":"","until":"2026-12-29"},
{"kind":"investment","title":"عرض بيع صيدلية في سوق القزازين","area":"دمشق · شارع بغداد","summary":"يشير الإعلان إلى مساحة قدرها 45 م². ينبغي التأكد من بقاء العرض وتفاصيل الملكية والتجهيزات قبل أي اتفاق.","url":"https://www.dalelo.com/properties/commercial/sydly-llby-shr-bgdd-195262.html","date":"","until":"2026-12-29"},
{"kind":"investment","title":"عرض لصيدلية قائمة في حي الوحدة","area":"ريف دمشق · جرمانا","summary":"الموقع المعلن في شارع كشكول والمساحة المذكورة 43 م². الإعلان قديم، ويحتاج تأكيداً جديداً من صاحب العرض.","url":"https://www.dalelo.com/properties/commercial/sydly-llby-193029.html","date":"","until":"2026-12-29"},
{"kind":"org","title":"بيوميد فارما · صفحة التوظيف","area":"دمشق","summary":"مرجع لمتابعة ما تعرضه الشركة عبر موقعها. وجود صفحة للتوظيف لا يؤكد وجود شاغر مفتوح.","url":"https://www.biomedpharma-sy.com/Career/Ar","date":"","until":"2027-03-22"},
{"kind":"science","title":"مراجعة الأدوية عند الخروج من المستشفى","area":"سلامة الدواء","summary":"ناقش مع الفريق كيف تُقارن قائمة الأدوية السابقة بقائمة الخروج. من يشرح للمريض ما تغيّر، ومن يتابع أي اختلاف غير مفسر؟ مرجع من منظمة الصحة العالمية.","url":"https://www.who.int/publications/i/item/WHO-UHC-SDS-2019.9","date":"2019-06-20","until":"2027-06-22"},
{"kind":"science","title":"خمس لحظات للحوار حول سلامة الدواء","area":"التثقيف الصيدلاني","summary":"أداة من منظمة الصحة العالمية لإشراك المريض ومقدّم الرعاية في الحوار الدوائي. جرّب إعداد سؤال واضح لكل مرحلة من بدء العلاج إلى مراجعته وإيقافه.","url":"https://www.who.int/publications/i/item/WHO-HIS-SDS-2019.4","date":"","until":"2027-06-22"},
{"kind":"science","title":"كيف نرتب أولويات مراجعة الأدوية المتعددة؟","area":"الصيدلة السريرية","summary":"تقرير تقني من منظمة الصحة العالمية حول تعدد الأدوية. موضوع للنقاش المهني حول دور الصيدلي في المراجعة المشتركة مع المريض والفريق المعالج.","url":"https://www.who.int/publications/i/item/medication-safety-in-polypharmacy-technical-report","date":"","until":"2027-06-22"},
{"kind":"science","title":"متى ترتفع مخاطر الخطأ الدوائي؟","area":"سلامة الدواء","summary":"يعرض مرجع منظمة الصحة العالمية أثر الدواء نفسه وظروف المريض وبيئة العمل. ناقش مع فريق الصيدلية أين يمكن إضافة خطوة تحقق أثناء صرف الأدوية عالية الخطورة.","url":"https://www.who.int/publications/i/item/medication-safety-in-high-risk-situations","date":"2019-06-05","until":"2027-06-22"}
]
$seed$::jsonb) as added;
notify pgrst,'reload schema';
commit;
select has_function_privilege('authenticated','public.elixir_content_v7(text,jsonb)','execute') as member_access,
has_function_privilege('anon','public.elixir_content_v7(text,jsonb)','execute') as guest_access,
(select count(*) from elixir_editorial.items where stage='pending' and expires>=(now() at time zone 'Asia/Damascus')::date) as pending;
