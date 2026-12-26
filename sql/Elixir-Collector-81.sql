-- Elixir 8.0 | الجمع اليومي من المصادر. نفّذه بعد Elixir-Security-80.sql.
--  * كل مادة مجموعة تدخل «بانتظار المراجعة». لا يُنشر شيء إلا بقرار الإدارة.
--  * يظهر مفتاح الجمع في النتيجة مرة واحدة. ضعه في GitHub ولا ترسله لأحد.
--  * إعادة التنفيذ تصدر مفتاحاً جديداً وتبطل السابق.
begin;
do $$ begin
 if to_regprocedure('elixir_editorial.load_batch(jsonb)') is null or to_regclass('elixir_editorial.sources760') is null then raise exception 'Wrong project'; end if;
end $$;

-- إيقاف النشر التلقائي في قناة الإدخال السابقة: تبقى تعمل، لكن إلى المراجعة فقط.
create or replace function elixir_editorial.ingest_v71(secret text, material jsonb) returns text
language plpgsql security definer set search_path='' as $$
begin
 if length(secret) is distinct from 72 or not exists(select from elixir_editorial.bridge_key where hashed=sha256(convert_to(secret,'UTF8'))) then raise exception 'Access denied'; end if;
 if jsonb_typeof(material) is distinct from 'object' or length(material::text)>9000 then raise exception 'Invalid entry'; end if;
 if (material->>'until')::date<(now() at time zone 'Asia/Damascus')::date then return 'expired'; end if;
 if elixir_editorial.load_batch(jsonb_build_array(material))=0 then return 'duplicate'; end if;
 return 'pending';
end $$;

create table if not exists elixir_editorial.collector_key81(singleton boolean primary key default true check(singleton), hashed bytea not null, issued timestamptz not null default now());
alter table elixir_editorial.collector_key81 enable row level security;
revoke all on elixir_editorial.collector_key81 from public,anon,authenticated;

create or replace function elixir_editorial.collect81(secret text, op text, args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare entry jsonb; added int:=0; duplicate int:=0; rejected int:=0; waiting int; feed_name text:=args->>'feed';
begin
 if length(coalesce(secret,''))<>64 or not exists(select from elixir_editorial.collector_key81 where hashed=sha256(convert_to(secret,'UTF8'))) then
  raise exception 'Access denied' using errcode='42501';
 end if;
 if op='sources' then
  return (select coalesce(jsonb_agg(jsonb_build_object('label',label,'url',url) order by label),'[]') from elixir_editorial.sources760 where active);
 elsif op='submit' then
  if feed_name is null or feed_name not in ('jobs','property','news','papers') or jsonb_typeof(args->'items') is distinct from 'array'
   or jsonb_array_length(args->'items')>100 or length(args::text)>300000 then raise exception 'Invalid batch'; end if;
  -- سقف يحمي قائمة المراجعة من الإغراق إن تسرّب المفتاح.
  select count(*) into waiting from elixir_editorial.items where stage='pending' and expires>=current_date;
  for entry in select value from jsonb_array_elements(args->'items') loop
   if waiting+added>=600 then rejected:=rejected+1; continue; end if;
   begin
    if elixir_editorial.load_batch(jsonb_build_array(entry))=1 then added:=added+1; else duplicate:=duplicate+1; end if;
   exception when others then rejected:=rejected+1;
   end;
  end loop;
  insert into elixir_editorial.runs(feed,added,skipped,result) values(feed_name,added,rejected,'ok');
  return jsonb_build_object('added',added,'duplicate',duplicate,'rejected',rejected);
 end if;
 raise exception 'Invalid operation';
end $$;
revoke all on function elixir_editorial.collect81(text,text,jsonb) from public,anon,authenticated;
grant execute on function elixir_editorial.collect81(text,text,jsonb) to anon;
grant usage on schema elixir_editorial to anon;
create or replace function public.elixir_collect81(secret text, op text, args jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select elixir_editorial.collect81(secret,op,args) $$;
revoke all on function public.elixir_collect81(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.elixir_collect81(text,text,jsonb) to anon;

-- شرط الروابط القديم يرفض قنوات تلغرام. نُبقيه كما هو لكل الروابط، ونستثني منه
-- قنوات تلغرام العامة والمواقع الأربعة المستخدمة أدناه فقط.
do $$ declare old_rule text; begin
 select pg_get_expr(conbin,conrelid) into old_rule from pg_constraint
  where conrelid='elixir_editorial.sources760'::regclass and conname='sources760_url_check' and contype='c';
 if old_rule is not null then
  alter table elixir_editorial.sources760 drop constraint sources760_url_check;
  execute format('alter table elixir_editorial.sources760 add constraint sources760_url_81 check ((%s) or url ~ %L or url = any(%L::text[])) not valid',
   old_rule,'^https://t[.]me/s/[A-Za-z0-9_]{4,64}/$',
   array['https://sana.sy/health/','https://www.ema.europa.eu/en/news/','https://www.fda.gov/drugs/','https://europepmc.org/article/']);
 end if;
end $$;

-- مصادر أولية. أوقف أي مصدر أو احذفه من لوحة الإدارة.
insert into elixir_editorial.sources760(label,url,active)
select v.label,v.url,true from (values
 ('تلغرام · فرص عمل الأدوية السورية','https://t.me/s/syrdrugsJobs/'),
 ('تلغرام · صيادلة للغد','https://t.me/s/ph_student/'),
 ('تلغرام · فرص عمل في دمشق','https://t.me/s/jobtrainings/'),
 ('تلغرام · وظفني','https://t.me/s/wazafne175/'),
 ('تلغرام · دورات تدريبية في سوريا','https://t.me/s/TrainingcoursesinSyriaandTurkey/'),
 ('سانا · الصحة','https://sana.sy/health/'),
 ('وكالة الأدوية الأوروبية EMA','https://www.ema.europa.eu/en/news/'),
 ('إدارة الغذاء والدواء FDA','https://www.fda.gov/drugs/'),
 ('Europe PMC · أبحاث ومراجعات الصيدلة','https://europepmc.org/article/')
) v(label,url) where not exists(select from elixir_editorial.sources760 s where s.url=v.url);

-- مسودتان لقسم المؤسسات من موقعي الشركتين.
select elixir_editorial.load_batch(jsonb_build_array(
 jsonb_build_object('kind','org','title','ألفا – حلب للصناعات الدوائية','area','حلب','summary',E'النشاط: تصنيع الأدوية\nسنة التأسيس: 1990\nالموقع الرسمي للشركة. راجعه لمعرفة المنتجات وطرق التواصل.','url','https://alpha-syria.com/','date','','until',(current_date+180)::text),
 jsonb_build_object('kind','org','title','ابن الهيثم للصناعات الدوائية','area','حلب واللاذقية','summary',E'النشاط: تصنيع الأدوية\nسنة التأسيس: 1992\nالموقع الرسمي للشركة. راجعه لمعرفة المنتجات وطرق التواصل.','url','https://ibn-alhaytham.com/en/home','date','','until',(current_date+180)::text)
));

create temp table new_key on commit drop as select replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','') as k;
insert into elixir_editorial.collector_key81(singleton,hashed) select true,sha256(convert_to(k,'UTF8')) from new_key
 on conflict(singleton) do update set hashed=excluded.hashed,issued=now();
notify pgrst,'reload schema';
select k as "ELIXIR_COLLECTOR_KEY - انسخه الآن" from new_key;
commit;
