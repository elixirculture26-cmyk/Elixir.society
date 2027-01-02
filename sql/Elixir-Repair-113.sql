-- Elixir 11.2.1: أربعة إصلاحات. آمن لإعادة التنفيذ، ولا يغيّر الصلاحيات أو بيانات الأعضاء.
-- النتيجة الصحيحة: true | true | true | true
begin;
set local lock_timeout='5s';

-- 1) حد لطلبات التواصل. كان السحب ثم الإرسال يتكرر بلا حد، ويصل كل مرة تنبيه إلى هاتف العضو.
create table if not exists elixir_jobs_private.connects113(
 sender uuid not null references auth.users on delete cascade,
 recipient uuid not null references auth.users on delete cascade,
 at_time timestamptz not null default now());
create index if not exists connects113_sender on elixir_jobs_private.connects113(sender,at_time);
create index if not exists connects113_recipient on elixir_jobs_private.connects113(recipient);
alter table elixir_jobs_private.connects113 enable row level security;
revoke all on elixir_jobs_private.connects113 from public,anon,authenticated;

create or replace function elixir_jobs_private.limit113() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(1130,hashtext(new.sender::text));
 if (select count(*) from elixir_jobs_private.connects113 where sender=new.sender and at_time>now()-interval '1 day')>=30
 or (select count(*) from elixir_jobs_private.connects113 where sender=new.sender and recipient=new.recipient and at_time>now()-interval '30 days')>=2
 then raise exception 'limit' using errcode='PT429';end if;
 insert into elixir_jobs_private.connects113(sender,recipient) values(new.sender,new.recipient);
 return new;
end $$;
revoke all on function elixir_jobs_private.limit113() from public,anon,authenticated;
drop trigger if exists zz_limit113 on elixir_jobs_private.links94;
-- بعد الإدراج الفعلي فقط، فلا يُحسب الطلب المكرر أو الممنوع.
create trigger zz_limit113 after insert on elixir_jobs_private.links94 for each row execute function elixir_jobs_private.limit113();

-- 2) ورديات الدفعة الواحدة متشابهة النص عمداً. لا يعدّها المراقب إعلاناً مكرراً.
do $$
declare src text:=pg_get_functiondef('elixir_watch.inspect(text,uuid,text,text,text,uuid,timestamptz,text,text)'::regprocedure);
 old_part text:='where p.id<>r and p.status<>''rejected''';
 new_part text:='where p.id<>r and not (k=''shift'' and p.route_code=''shift'' and p.owner_id=who and p.created_at=stamp) and p.status<>''rejected''';
begin
 if position(new_part in src)=0 then
  if position(old_part in src)=0 then raise exception 'نص دالة المراقبة مختلف عن المتوقع. لم يتغير شيء.';end if;
  execute replace(src,old_part,new_part);
 end if;
end $$;
-- إغلاق التنبيهات القديمة التي نتجت عن هذا الخطأ وحده.
update elixir_watch.alerts a set closed=now(),result='automatic',reason='ورديات من دفعة واحدة'
where a.code='R01' and a.scope='member' and a.closed is null and exists(
 select from public.elixir_posts p join public.elixir_posts q on q.owner_id=p.owner_id and q.created_at=p.created_at and q.id<>p.id and q.route_code='shift' and q.body=p.body
 where p.id=a.ref and p.route_code='shift')
and not exists(select from public.elixir_posts p join public.elixir_posts q on q.id<>p.id and q.body=p.body and q.status<>'rejected' and (q.owner_id<>p.owner_id or q.created_at<>p.created_at) and q.created_at between p.created_at-interval '7 days' and p.created_at where p.id=a.ref);

-- 3) تنظيف يومي. سجل المهام المجدولة يزيد نحو 2700 صف يومياً ولا يُحذف وحده.
create or replace function elixir_watch.clean113() returns void language plpgsql set search_path='' as $$
begin
 delete from cron.job_run_details where start_time<now()-interval '30 days';
 delete from elixir_jobs_private.connects113 where at_time<now()-interval '31 days';
 update elixir_watch.alerts a set closed=now(),result='removed' where closed is null and scope='member' and ref is not null and not exists(select from public.elixir_posts where id=a.ref);
 delete from elixir_jobs_private.terms86 t where not exists(select from public.elixir_posts where id=t.ref) and not exists(select from elixir_editorial.items where id=t.ref);
end $$;
revoke all on function elixir_watch.clean113() from public,anon,authenticated;
select cron.schedule('elixir-clean113','25 0 * * *','select elixir_watch.clean113()') where not exists(select from cron.job where jobname='elixir-clean113');

-- 4) بصمة لدعوات البديل والعلاقات داخل النبضة، فلا تُجلب القوائم كل دقيقة دون تغيير.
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
   +(select count(*) from public.elixir_posts p join elixir_jobs_private.contacts c on c.job=p.id join elixir_jobs_private.applications a on a.job=p.id where p.owner_id=me and not a.received),
  'relief',(select concat_ws('/',count(*),extract(epoch from max(changed))) from elixir_jobs_private.relief87 where me in (host,worker)),
  'links',concat_ws('/',(select concat_ws('/',count(*),extract(epoch from max(changed))) from elixir_jobs_private.links94 where me in (sender,recipient)),
   (select concat_ws('/',count(*),extract(epoch from max(updated))) from elixir_jobs_private.badges94 where person=me)));
end $$;
revoke all on function elixir_directory_internal.pulse83() from public,anon,authenticated;
grant execute on function elixir_directory_internal.pulse83() to authenticated;
commit;

select exists(select from pg_trigger where tgname='zz_limit113' and tgenabled='O') as "حد التواصل",
 position('p.created_at=stamp' in pg_get_functiondef('elixir_watch.inspect(text,uuid,text,text,text,uuid,timestamptz,text,text)'::regprocedure))>0 as "الورديات",
 exists(select from cron.job where jobname='elixir-clean113') as "التنظيف",
 position('''relief''' in pg_get_functiondef('elixir_directory_internal.pulse83()'::regprocedure))>0 as "النبضة";
