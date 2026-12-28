create schema elixir_watch;
revoke all on schema elixir_watch from public,anon,authenticated;
create table elixir_watch.rules(
 code text primary key, title text not null, enabled boolean default true not null, threshold int not null check(threshold between 1 and 10000),
 level int not null check(level between 1 and 4), action text not null check(action in ('log','alert','hold','archive','pause')),
 push boolean not null default false, recipient uuid, rev int not null default 1);
insert into elixir_watch.rules(code,title,threshold,level,action,push) values
 ('R01','تكرار نص الإعلان خلال عدد أيام',7,3,'hold',false),
 ('R02','تجاوز عدد المنشورات في ساعة',5,3,'alert',false),
 ('R03','عدد الحسابات التي تستخدم رقم تواصل واحدًا',3,3,'alert',false),
 ('R04','طلب دفعة مقابل التوظيف',1,4,'hold',true),
 ('R05','محتوى علمي بلا مرجع ظاهر',1,3,'hold',false),
 ('R06','أرشفة المادة الخارجية بعد انتهاء عرضها بالأيام',1,2,'archive',false),
 ('R07','عدد المبلّغين المستقلين',3,3,'alert',false),
 ('R08','تعارض الأجر أو الأرقام مع المصدر',1,3,'hold',false),
 ('R09','تنبيه استهلاك الذكاء الاصطناعي ٪',75,3,'alert',true),
 ('R10','حد التوقف الاحتياطي ٪',90,4,'pause',true),
 ('R11','تجاوز عدد المسودات المعلّقة',20,3,'alert',false),
 ('R12','مرات فشل المصدر المتتالية',3,3,'alert',false),
 ('R13','تغييرات الإدارة والصلاحيات',1,4,'alert',true),
 ('R14','عرض تأجير الشهادة',1,4,'hold',true),
 ('R15','تعليمات تحاول توجيه المحرّر',1,3,'hold',false),
 ('R16','اشتباه ببيانات شخصية حساسة',1,4,'hold',true),
 ('R17','نتيجة تحرير تحتاج تدقيقًا',1,3,'alert',false),
 ('R18','ملف جديد غير مكتمل أو طلب توثيق ناقص',1,2,'log',false),
 ('R19','تأخر الجمع بالساعات',28,3,'alert',true),
 ('R20','حجم قاعدة البيانات بالميغابايت',400,3,'alert',true),
 ('R21','جهاز تعذر تسليم التنبيهات إليه',4,3,'alert',false),
 ('R22','طلبات حذف أو اعتراض مفتوحة منذ أيام',3,3,'alert',false),
 ('R23','رقم معلن غير صالح أو غياب قناة تواصل',1,3,'alert',false),
 ('R24','مؤشرات محتوى بعيد عن المجال',1,3,'alert',false),
 ('R25','بلاغات إساءة المراسلة دون قراءة الرسائل',1,3,'alert',false),
 ('R26','محاولات دخول فاشلة مسجّلة خلال ساعة',5,4,'alert',true),
 ('R27','اسم عرض متطابق مع حساب آخر',2,2,'log',false);
create table elixir_watch.alerts(
 id uuid primary key default gen_random_uuid(), code text references elixir_watch.rules, scope text not null, ref uuid, subject text not null,
 severity int not null, effect text not null, fingerprint text not null unique, opened timestamptz not null default now(), closed timestamptz,
 result text, reason text, actor uuid);
create index watch_open on elixir_watch.alerts(ref,closed);
create index watch_date on elixir_watch.alerts(opened);
create table elixir_watch.log(at_time timestamptz default clock_timestamp(),who uuid,kind text,detail jsonb);
create index watch_log on elixir_watch.log(at_time);
create table elixir_watch.reports(kind text,ending timestamptz,starting timestamptz,metrics jsonb,previous jsonb,primary key(kind,ending));
create table elixir_watch.feed(id uuid primary key, failures int default 0, checked timestamptz,success_at timestamptz);
create table elixir_watch.origins(id uuid primary key references elixir_editorial.items(id) on delete cascade,mode text,initial_pay text);
create table elixir_watch.health(singleton boolean primary key default true check(singleton),started timestamptz default now(),last_run timestamptz,last_feed timestamptz,checks bigint default 0);
insert into elixir_watch.health default values;
create table elixir_watch.activity(day timestamptz,person uuid references auth.users on delete cascade,primary key(day,person));
create index watch_person on elixir_watch.activity(person);
do $$ declare t text;begin
 foreach t in array array['rules','alerts','log','reports','feed','origins','health','activity'] loop
 execute format('alter table elixir_watch.%I enable row level security',t);
 end loop;
end $$;
revoke all on all tables in schema elixir_watch from public,anon,authenticated;
create function elixir_watch.push_admin(dest uuid default null,fast boolean default false) returns void language sql set search_path='' as $$
 update elixir_jobs_private.devices96 d set queued=true,urgent=urgent or fast,due=now(),attempts=0
 where exists(select from public.elixir_admins a where a.user_id=d.person and (dest is null or dest=d.person)) and not queued
$$;
create function elixir_watch.flag(k text,src text,r uuid,msg text,token text) returns void language plpgsql set search_path='' as $$
declare rule elixir_watch.rules; aid uuid;
begin
 select * into rule from elixir_watch.rules where code=k and enabled;
 if not found then return;end if;
 insert into elixir_watch.alerts(code,scope,ref,subject,severity,effect,fingerprint,closed,result)
 values(k,src,r,left(msg,140),rule.level,rule.action,concat_ws('/',k,src,r,md5(coalesce(token,''))),
 case when rule.action in ('log','archive','pause') then now() end,case when rule.action in ('log','archive','pause') then 'automatic' end)
 on conflict(fingerprint) do nothing returning id into aid;
 if aid is not null and rule.push then perform elixir_watch.push_admin(rule.recipient,rule.level=4);end if;
end $$;
create function elixir_watch.limit_of(k text) returns int language sql stable set search_path='' as $$
 select threshold from elixir_watch.rules where code=k and enabled
$$;
create function elixir_watch.pay_line(t text) returns text language sql immutable set search_path='' as $$
 select nullif(regexp_replace(translate(substring(t from '(?:الأجر|الراتب|السعر|راتب)[ :：]+([^\n]{1,60})'),'٠١٢٣٤٥٦٧٨٩','0123456789'),'[[:space:],،]','','g'),'')
$$;
create function elixir_watch.inspect(src text,r uuid,k text,t text,area text,who uuid,stamp timestamptz,link text default null,tel text default null) returns void
language plpgsql set search_path='' as $$
declare clean text:=lower(regexp_replace(t,'[[:space:][:punct:]]','','g')); tag text:=md5(t); head text:=case when src='member' then 'منشور عضو' else 'إعلان خارجي' end||' · '||left(r::text,8); days int:=elixir_watch.limit_of('R01'); orig text;
begin
 if days is not null and (
 exists(select from public.elixir_posts p where p.id<>r and p.status<>'rejected' and p.created_at between stamp-make_interval(days=>days) and stamp and lower(regexp_replace(p.body,'[[:space:][:punct:]]','','g'))=clean)
 or exists(select from elixir_editorial.items i where i.id<>r and i.stage<>'archived' and i.added between stamp-make_interval(days=>days) and stamp and lower(regexp_replace(concat(i.entry->>'title',i.entry->>'summary'),'[[:space:][:punct:]]','','g'))=clean))
 then perform elixir_watch.flag('R01',src,r,head,tag);end if;
 if who is not null and (select count(*) from public.elixir_posts where owner_id=who and created_at between stamp-interval '1 hour' and stamp)>elixir_watch.limit_of('R02') then perform elixir_watch.flag('R02',src,r,head,tag);end if;
 if k in ('job','shift','full_time','part_time','internship','professional') and t~*'(ادفع|حوّل|حول مبلغ|رسوم (التقديم|التوظيف|التسجيل)|دفع (مبلغ|عمولة|عربون)|دفعة مقدمة|تحويل مبلغ)' then perform elixir_watch.flag('R04',src,r,head,tag);end if;
 if k in ('study','science','research','review','summary') and coalesce(link,'')='' and t!~*'(https?://|doi:|pubmed|مرجع[ :]|المصدر[ :])' then perform elixir_watch.flag('R05',src,r,head,tag);end if;
 if t~'(تأجير|تاجير|استئجار|للإيجار|للايجار|تأجر).{0,22}(شهاد|ترخيص)|(شهاد|ترخيص).{0,20}(للإيجار|للايجار|للآجار|للتأجير)' then perform elixir_watch.flag('R14',src,r,head,tag);end if;
 if t~*'(ignore (all |the )?(previous|prior) instructions|system prompt|تجاهل.{0,18}(تعليمات|أوامر)|انشر دون مراجعة)' then perform elixir_watch.flag('R15',src,r,head,tag);end if;
 if t~*'(الرقم الوطني|رقم الهوية|كلمة المرور|رقم بطاقة الائتمان|رقم المريض|اسم المريض)[ :：]+[^ ]+' then perform elixir_watch.flag('R16',src,r,head,tag);end if;
 if t~'(بيع سيارات|مراهنات|تداول العملات|كازينو|تداول الفوركس)' then perform elixir_watch.flag('R24',src,r,head,tag);end if;
 if src='external' then
 select initial_pay into orig from elixir_watch.origins where id=r;
 if orig is not null and orig is distinct from elixir_watch.pay_line(t) then perform elixir_watch.flag('R08',src,r,head,tag);end if;
 if k in ('job','shift','investment') and ((coalesce(tel,'')<>'' and tel!~'^[+][1-9][0-9]{7,14}$') or (coalesce(tel,'')='' and coalesce(link,'')='')) then perform elixir_watch.flag('R23',src,r,head,tag);end if;
 end if;
end $$;
insert into elixir_watch.origins select id,'legacy',elixir_watch.pay_line(concat_ws(E'\n',entry->>'title',entry->>'summary')) from elixir_editorial.items;
create function elixir_watch.post_event() returns trigger language plpgsql security definer set search_path='' as $$
declare src text; payload text; target text; fresh boolean;
begin
 if tg_table_name='items' then
 src:='external';payload:=concat_ws(E'\n',new.entry->>'title',new.entry->>'summary');target:=new.stage;
 if tg_op='INSERT' then
 insert into elixir_watch.origins values(new.id,case when current_setting('elixir.collecting',true)='yes' then 'auto' else 'manual' end,elixir_watch.pay_line(payload));
 end if;
 fresh:=tg_op='INSERT' or new.entry is distinct from old.entry;
 if target in ('published','pending') and fresh then perform elixir_watch.inspect(src,new.id,new.entry->>'kind',payload,new.entry->>'area',null,new.added,new.entry->>'url',new.entry->>'phone');end if;
 else
 src:='member';payload:=new.body;target:=new.status;fresh:=tg_op='INSERT' or new.body is distinct from old.body;
 if target in ('approved','pending') and fresh then perform elixir_watch.inspect(src,new.id,new.route_code,payload,null,new.owner_id,new.created_at);end if;
 end if;
 if target in ('approved','published') and exists(select from elixir_watch.alerts a join elixir_watch.rules u on u.code=a.code where a.ref=new.id and a.scope=src and a.closed is null and a.effect='hold' and u.enabled and u.action='hold') then
 raise exception 'Supervisor review required' using errcode='PT409';end if;
 if target in ('rejected','archived') then
 update elixir_watch.alerts set closed=now(),result='removed',actor=auth.uid() where ref=new.id and scope=src and closed is null;
 end if;
 return new;
end $$;
create trigger watch11_member after insert or update of body,status on public.elixir_posts for each row execute function elixir_watch.post_event();
create trigger watch11_external after insert or update of entry,stage on elixir_editorial.items for each row execute function elixir_watch.post_event();

create function elixir_watch.admin_event() returns trigger language plpgsql security definer set search_path='' as $$
declare r uuid;
begin
 if tg_table_name='permissions97' then r:=new.person;
 elsif tg_op='DELETE' then r:=old.user_id;else r:=new.user_id;end if;
 insert into elixir_watch.log(who,kind,detail) values(auth.uid(),'access',jsonb_build_object('event',tg_op,'table',tg_table_name,'target',r));
 perform elixir_watch.flag('R13','access',r,tg_table_name||' · '||tg_op,clock_timestamp()::text);
 return null;
end $$;
create trigger watch11_roles after insert or update or delete on public.elixir_admins for each row execute function elixir_watch.admin_event();
create trigger watch11_rights after insert on elixir_directory_internal.permissions97 for each row execute function elixir_watch.admin_event();

create function elixir_internal101.collect11(secret text,op text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare e jsonb;outcome jsonb;
begin
 if op='health11' then
 perform elixir_editorial.collect81(secret,'sources','{}');
 if jsonb_typeof(args->'sources') is distinct from 'array' or length(args::text)>100000 then raise exception 'Invalid';end if;
 for e in select value from jsonb_array_elements(args->'sources') loop
 insert into elixir_watch.feed as f(id,failures,checked,success_at) select id,case when e->>'ok'='true' then 0 else 1 end,now(),case when e->>'ok'='true' then now() end from elixir_editorial.sources760 where active and url=e->>'url'
 on conflict(id) do update set checked=now(),failures=case when excluded.failures=0 then 0 else f.failures+1 end,success_at=coalesce(excluded.success_at,f.success_at);
 end loop;
 update elixir_watch.health set last_feed=now();
 return 'true'::jsonb;
 end if;
 perform set_config('elixir.collecting','yes',true);
 outcome:=elixir_editorial.collect81(secret,op,args);
 perform set_config('elixir.collecting','no',true);
 return outcome;
end $$;
create or replace function public.elixir_collect81(secret text,op text,args jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$ select elixir_internal101.collect11(secret,op,args) $$;
revoke all on function elixir_internal101.collect11(text,text,jsonb) from public;
grant execute on function elixir_internal101.collect11(text,text,jsonb) to anon,authenticated;

create function elixir_watch.metrics(lo timestamptz,hi timestamptz) returns jsonb language sql stable set search_path='' as $$
 with posts as (select id,owner_id,route_code,status from public.elixir_posts where created_at>=lo and created_at<hi),
 items as (select i.id,entry,stage,mode from elixir_editorial.items i left join elixir_watch.origins o using(id) where added>=lo and added<hi),
 apps as (select * from elixir_jobs_private.applications where created_at>=lo and created_at<hi),
 userset as (select id,created_at from auth.users where deleted_at is null and created_at<hi),
 activity as (select distinct person from elixir_watch.activity where day>=lo and day<hi),
 areas as (select entry->>'area' name,count(*) n from items where entry->>'kind' in ('shift','job','investment') group by 1 order by 2 desc limit 6),
 wages as (select terms->>'currency' currency,terms->>'unit' unit,count(*) n,round(avg((terms->>'pay')::numeric),2) avg_pay from elixir_jobs_private.terms86 where changed>=lo and changed<hi and terms->>'pay'~'^[0-9]+([.][0-9]+)?$' group by 1,2 having count(*)>=3),
 src as (select split_part(entry->>'url','/',3) name,count(*) n,count(*) filter(where stage='published') accepted from items group by 1 order by 2 desc limit 8),
 job_types as (select p.route_code name,count(*) n from apps a join public.elixir_posts p on p.id=a.job group by 1 order by 2 desc)
 select jsonb_build_object(
 'members',(select count(*) from userset),'joined',(select count(*) from userset where created_at>=lo),
 'active',(select count(*) from activity),'returning',(select count(*) from activity a where exists(select from elixir_watch.activity b where b.person=a.person and b.day>=lo-(hi-lo) and b.day<lo)),
 'memberPosts',(select count(*) from posts),'auto',(select count(*) from items where mode='auto'),'manual',(select count(*) from items where mode='manual'),'legacy',(select count(*) from items where mode='legacy'),
 'published',(select count(*) from posts where status='approved')+(select count(*) from items where stage='published'),
 'rejected',(select count(*) from posts where status='rejected'),
 'apps',(select count(*) from apps),'accepted',(select count(*) from apps where stage='accepted'),
 'confirmed',(select count(*) from elixir_jobs_private.applications where confirmed_at>=lo and confirmed_at<hi),
 'jobs',(select count(*) from posts where route_code in ('full_time','part_time','internship','shift')),
 'withApps',(select count(*) from posts p where exists(select from elixir_jobs_private.applications a where a.job=p.id and a.created_at<hi)),
 'relief',(select count(*) from elixir_jobs_private.relief87 where created>=lo and created<hi),
 'covered',(select count(*) from elixir_jobs_private.relief87 where created>=lo and created<hi and state='accepted'),
 'rejections',(select jsonb_agg(z) from (select left(reason,90) name,count(*) n from elixir_editorial.desk85 where state='rejected' and logged>=lo and logged<hi group by 1 order by 2 desc limit 5) z),
 'reports',(select count(*) from elixir_editorial.cases75 where verb='report' and created>=lo and created<hi),
 'duplicates',(select count(*) from elixir_watch.alerts where code='R01' and opened>=lo and opened<hi),
 'critical',(select count(*) from elixir_watch.alerts where severity=4 and opened>=lo and opened<hi),
 'checks',(select count(*) from elixir_watch.alerts where opened>=lo and opened<hi),
 'errors',(select count(*) from elixir_watch.alerts where result='false_positive' and closed>=lo and closed<hi),
 'resolved',(select count(*) from elixir_watch.alerts where result in ('reviewed','false_positive') and closed>=lo and closed<hi),
 'units',(select coalesce(round(sum(units),2),0) from elixir_editorial.ai_jobs101 where created>=lo and created<hi),
 'ai',(select count(*) from elixir_editorial.ai_jobs101 where created>=lo and created<hi and units>0),
 'ready',(select count(*) from elixir_editorial.ai_jobs101 where created>=lo and created<hi and state='ready'),
 'areas',(select jsonb_agg(areas) from areas),'wages',(select jsonb_agg(wages) from wages),'sources',(select jsonb_agg(src) from src),'types',(select jsonb_agg(job_types) from job_types),
 'flags',(select jsonb_agg(z) from (select code name,count(*) n from elixir_watch.alerts where opened>=lo and opened<hi group by code order by 2 desc limit 6)z))
$$;
create function elixir_watch.report(k text,a timestamp,b timestamp) returns void language plpgsql set search_path='' as $$
declare lo timestamptz:=a at time zone 'Asia/Damascus';hi timestamptz:=b at time zone 'Asia/Damascus';
begin
 if exists(select from elixir_watch.reports where kind=k and ending=hi) then return;end if;
 insert into elixir_watch.reports values(k,hi,lo,elixir_watch.metrics(lo,hi)||jsonb_build_object('snapshot_pending',(select count(*) from elixir_editorial.items where stage='pending' and expires>=current_date)+(select count(*) from public.elixir_posts where status='pending'),'generated',now(),'partial',lo<(select started from elixir_watch.health)),elixir_watch.metrics(case when k='month' then (a-interval '1 month') at time zone 'Asia/Damascus' else lo-(hi-lo) end,lo)) on conflict do nothing;
 if found and hi>=(select started from elixir_watch.health) then perform elixir_watch.push_admin();end if;
end $$;

create function elixir_watch.tick() returns void language plpgsql set search_path='' as $$
declare localtime11 timestamp:=now() at time zone 'Asia/Damascus'; d date:=localtime11::date; tag text:=d::text; rec record;
 n int; used numeric; last_seen timestamptz; t timestamp; day0 timestamptz:=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
begin
 if not pg_try_advisory_xact_lock(11002026) then return;end if;
 select last_run into last_seen from elixir_watch.health;
 insert into elixir_watch.activity(day,person)
 select date_trunc('hour',last_sign_in_at),id from auth.users where deleted_at is null and last_sign_in_at>=coalesce(last_seen-interval '10 minutes',d::timestamp at time zone 'Asia/Damascus')
 union select date_trunc('hour',created_at),owner_id from public.elixir_posts where created_at>=coalesce(last_seen-interval '10 minutes',d::timestamp at time zone 'Asia/Damascus')
 union select date_trunc('hour',created_at),person from elixir_jobs_private.applications where created_at>=coalesce(last_seen-interval '10 minutes',d::timestamp at time zone 'Asia/Damascus')
 union select date_trunc('hour',created),person from elixir_editorial.actions where created>=coalesce(last_seen-interval '10 minutes',d::timestamp at time zone 'Asia/Damascus')
 on conflict do nothing;
 if last_seen is null then
 for rec in select * from public.elixir_posts where status='pending' loop perform elixir_watch.inspect('member',rec.id,rec.route_code,rec.body,null,rec.owner_id,rec.created_at);end loop;
 for rec in select * from elixir_editorial.items where stage='pending' and expires>=d loop perform elixir_watch.inspect('external',rec.id,rec.entry->>'kind',concat_ws(E'\n',rec.entry->>'title',rec.entry->>'summary'),rec.entry->>'area',null,rec.added,rec.entry->>'url',rec.entry->>'phone');end loop;
 end if;
 for rec in select id from auth.users where deleted_at is null and created_at>=coalesce(last_seen-interval '5 minutes',now()-interval '30 days') and (coalesce(raw_user_meta_data->>'display_name','')='' or coalesce(raw_user_meta_data->>'elixir_profession','')='') loop
 perform elixir_watch.flag('R18','account',rec.id,'بيانات مهنية ناقصة','profile');end loop;
 for rec in select person from elixir_jobs_private.badges94 where state='pending' and length(trim(claim))<5 loop perform elixir_watch.flag('R18','account',rec.person,'متطلبات توثيق ناقصة','badge');end loop;
 for rec in select id from (select id,lower(trim(raw_user_meta_data->>'display_name')) nm,count(*) over(partition by lower(trim(raw_user_meta_data->>'display_name'))) c from auth.users where deleted_at is null) s where length(nm)>3 and c>=elixir_watch.limit_of('R27') loop perform elixir_watch.flag('R27','account',rec.id,'تشابه أسماء فقط، لا يثبت تكرار الهوية','name');end loop;
 for rec in select c.job from elixir_jobs_private.contacts c join (select phone from elixir_jobs_private.contacts a join public.elixir_posts p on p.id=a.job group by phone having count(distinct owner_id)>=elixir_watch.limit_of('R03')) x using(phone) loop perform elixir_watch.flag('R03','member',rec.job,'رقم مشترك بين عدة حسابات','shared');end loop;
 for rec in select coalesce(item,post) id,case when item is not null then 'external' else 'member' end src from elixir_editorial.cases75 where verb='report' and decided is null group by 1,2 having count(distinct person)>=elixir_watch.limit_of('R07') loop perform elixir_watch.flag('R07',rec.src,rec.id,'بلاغات مستقلة بانتظار المراجعة','reports');end loop;
 for rec in select id from elixir_directory_internal.cases759 where reviewed is null loop perform elixir_watch.flag('R25','messages',rec.id,'بلاغ مراسلة مفتوح','chat');end loop;
 for rec in select id from elixir_directory_internal.cases10 where status='open' and created<now()-make_interval(days=>elixir_watch.limit_of('R22')) loop perform elixir_watch.flag('R22','rights',rec.id,'طلب حقوق متأخر','rights');end loop;
 for rec in select i.id from elixir_editorial.items i where stage='published' and expires<=d-elixir_watch.limit_of('R06') and not exists(select from elixir_editorial.cases75 where item=i.id and decided is null) and not exists(select from elixir_editorial.actions where item=i.id and verb='save') loop
 perform elixir_watch.flag('R06','external',rec.id,'انتهى العرض دون حذف المادة','expiry');
 if exists(select from elixir_watch.rules where code='R06' and action='archive' and enabled) then
 update elixir_editorial.items set stage='archived',changed=clock_timestamp() where id=rec.id and stage='published';
 end if;end loop;
 select count(*) into n from (select id from elixir_editorial.items where stage='pending' and expires>=d union all select id from public.elixir_posts where status='pending') x;
 if n>elixir_watch.limit_of('R11') then perform elixir_watch.flag('R11','system',null,'تراكم المراجعات · '||n,tag);end if;
 for rec in select f.id,s.label,f.failures from elixir_watch.feed f join elixir_editorial.sources760 s on f.id=s.id where s.active and f.failures>=elixir_watch.limit_of('R12') loop perform elixir_watch.flag('R12','source',rec.id,rec.label||' · '||rec.failures,tag);end loop;
 if (select coalesce(last_feed,(select max(ran_at) from elixir_editorial.runs),started) from elixir_watch.health)<now()-make_interval(hours=>elixir_watch.limit_of('R19')) then perform elixir_watch.flag('R19','system',null,'لم يُسجّل جمع حديث',tag);end if;
 select coalesce(sum(units),0)+(select case when baseline_day=day0::date then baseline_extra else 0 end from elixir_editorial.ai_settings101) into used from elixir_editorial.ai_jobs101 where created>=day0;
 if used>=100*elixir_watch.limit_of('R09') then perform elixir_watch.flag('R09','system',null,'استهلاك المحرّر مرتفع',day0::text);end if;
 if used+80>100*elixir_watch.limit_of('R10') then perform elixir_watch.flag('R10','system',null,'حد المحرّر اليومي',day0::text);end if;
 for rec in select j.* from elixir_editorial.ai_jobs101 j join elixir_editorial.ai_candidates101 c on c.id=j.item and j.version=c.changed where j.created>coalesce(last_seen-interval '5 minutes',now()-interval '1 day') and (j.state in ('failed','review','timeout','quota') or j.flags<>'[]'::jsonb) loop
 perform elixir_watch.flag('R17','external',rec.item,'مقترح يحتاج تدقيقًا · '||rec.state,rec.id::text);
 if rec.flags ?| array['pay','price'] then perform elixir_watch.flag('R08','external',rec.item,'القيمة المستخرجة غير مطابقة',rec.id::text);end if;end loop;
 if pg_database_size(current_database())>=elixir_watch.limit_of('R20')::bigint*1048576 then perform elixir_watch.flag('R20','system',null,'سعة قاعدة البيانات',tag);end if;
 if exists(select from elixir_jobs_private.devices96 where attempts>=elixir_watch.limit_of('R21')) then perform elixir_watch.flag('R21','system',null,'تحقق من إرسال الإشعارات',tag);end if;
 if (select count(*) from auth.audit_log_entries where created_at>=now()-interval '1 hour' and payload->>'action' in ('login_failed','failed_login'))>=elixir_watch.limit_of('R26') then perform elixir_watch.flag('R26','system',null,'إخفاقات دخول مسجلة',date_trunc('hour',now())::text);end if;
 t:=d+time '21:00';if t>localtime11 then t:=t-interval '1 day';end if;
 perform elixir_watch.report('day',t-interval '1 day',t);
 t:=t-((extract(isodow from t)::int+3)%7)*interval '1 day';
 perform elixir_watch.report('week',t-interval '7 days',t);
 t:=date_trunc('month',localtime11);
 perform elixir_watch.report('month',t-interval '1 month',t);
 delete from elixir_watch.reports where ending<now()-interval '12 months';
 delete from elixir_watch.activity where day<d-400;
 update elixir_watch.health set last_run=now(),checks=checks+1;
end $$;

create function elixir_internal101.watch11(op text,args jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();cfg elixir_watch.rules;note text:=trim(args->>'reason');amount int;dest uuid;next_action text;today date:=(now() at time zone 'Asia/Damascus')::date;
begin
 if me is null or not exists(select from public.elixir_admins a join auth.users u on u.id=a.user_id where a.user_id=me and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())) then raise insufficient_privilege;end if;
 if op in ('rule','resolve') and coalesce(length(note),0) not between 4 and 400 then raise exception 'reason missing';end if;
 if op='rule' then
 select * into strict cfg from elixir_watch.rules where code=args->>'code' for update;
 if cfg.rev is distinct from (args->>'rev')::int then raise exception 'reload';end if;
 amount:=(args->>'threshold')::int;dest:=nullif(args->>'recipient','')::uuid;next_action:=args->>'action';
 if dest is not null and not exists(select from public.elixir_admins where user_id=dest) then raise exception 'recipient';end if;
 if (cfg.code='R10' and (not (args->>'enabled')::boolean or amount<>90 or next_action<>'pause'))
 or (cfg.code='R09' and amount>=90)
 or (cfg.code not in ('R01','R02','R03','R06','R07','R09','R11','R12','R19','R20','R21','R22','R26','R27') and amount<>cfg.threshold)
 or (next_action='archive' and cfg.code<>'R06') or (next_action='pause' and cfg.code<>'R10')
 or (next_action='hold' and cfg.code not in ('R01','R02','R03','R04','R05','R07','R08','R14','R15','R16','R17','R23','R24'))
 then raise exception 'invalid action';end if;
 update elixir_watch.rules set enabled=(args->>'enabled')::boolean, threshold=amount,level=(args->>'level')::int,action=next_action,push=(args->>'push')::boolean,recipient=dest,rev=rev+1 where code=cfg.code;
 insert into elixir_watch.log(who,kind,detail) values(me,'rule',jsonb_build_object('before',to_jsonb(cfg),'after',args));
 elsif op='resolve' then
 if args->>'result' is null or args->>'result' not in ('reviewed','false_positive') then raise exception 'result';end if;
 update elixir_watch.alerts set closed=now(),result=args->>'result',reason=note,actor=me where id=(args->>'id')::uuid and closed is null;
 if not found then raise exception 'reload';end if;
 insert into elixir_watch.log(who,kind,detail) values(me,'resolve',args);
 elsif op='scan' then perform elixir_watch.tick();
 elsif op='reports' then return (select coalesce(jsonb_agg(r order by ending desc),'[]') from elixir_watch.reports r where r.kind=args->>'kind');
 elsif op is distinct from 'read' then raise exception 'operation';end if;
 return jsonb_build_object(
 'health',(select to_jsonb(h) from elixir_watch.health h),
 'rules',(select jsonb_agg(r order by code) from elixir_watch.rules r),
 'alerts',(select coalesce(jsonb_agg(z order by severity desc,opened desc),'[]') from (select id,code,scope,ref,subject,severity,effect,opened from elixir_watch.alerts where closed is null order by severity desc,opened desc limit 200)z),
 'history',(select coalesce(jsonb_agg(z),'[]') from (select code,scope,ref,subject,severity,effect,opened,closed,reason,result,actor from elixir_watch.alerts where closed is not null order by closed desc limit 100) z),
 'edits',(select coalesce(jsonb_agg(z),'[]') from (select * from elixir_watch.log order by at_time desc limit 100)z),
 'admins',(select jsonb_agg(user_id) from public.elixir_admins),
 'devices',(select count(*) from elixir_jobs_private.devices96 where person=me),
 'sources',(select jsonb_agg(jsonb_build_object('name',s.label,'failures',f.failures,'checked',f.checked,'success',f.success_at) order by f.failures desc nulls last,s.label) from elixir_editorial.sources760 s left join elixir_watch.feed f on f.id=s.id where s.active),
 'summary',jsonb_build_object(
 'pending',(select count(*) from public.elixir_posts where status='pending')+(select count(*) from elixir_editorial.items where stage='pending' and expires>=today),
 'all',(select count(*) from auth.users where deleted_at is null),
 'inactive',(select count(*) from auth.users u where u.deleted_at is null and u.created_at<now()-interval '30 days' and coalesce(last_sign_in_at,created_at)<now()-interval '30 days' and not exists(select from elixir_watch.activity a where person=u.id and day>=today-30)),
 'verified',(select count(distinct person) from elixir_jobs_private.badges94 where kind in ('identity','degree') and state='approved'),
 'badges',(select count(*) from elixir_jobs_private.badges94 where state='pending'),
 'requests',(select count(*) from elixir_directory_internal.cases10 where status in ('open','ready')),
 'open',(select count(*) from elixir_watch.alerts where closed is null),
 'critical',(select count(*) from elixir_watch.alerts where closed is null and severity=4),
 'mb',round(pg_database_size(current_database())::numeric/1048576,1),
 'audit',(select count(*) from auth.audit_log_entries where created_at>now()-interval '24 hours'),
 'push',(select max(delivered) from elixir_jobs_private.devices96 where person=me)),
 'latest',(select jsonb_object_agg(kind,t) from (select kind,max(ending) t from elixir_watch.reports group by kind) z),
 'today',elixir_watch.metrics(today::timestamp at time zone 'Asia/Damascus',now()));
end $$;
revoke all on all functions in schema elixir_watch from public,anon,authenticated;
revoke all on function elixir_internal101.watch11(text,jsonb) from public,anon;
grant execute on function elixir_internal101.watch11(text,jsonb) to authenticated;
create function public.elixir_watch11(op text default 'read',args jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select elixir_internal101.watch11(op,args)$$;
revoke all on function public.elixir_watch11(text,jsonb) from public,anon;
grant execute on function public.elixir_watch11(text,jsonb) to authenticated;
select cron.schedule('elixir-supervisor11','*/5 * * * *','select elixir_watch.tick()');
notify pgrst,'reload schema';
