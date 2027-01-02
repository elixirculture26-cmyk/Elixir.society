-- Elixir 11.5.0: حذف سجل موظف، وتنبيهات مناوبات الفريق، وموافقة على الإصدار 10.1 من الوثيقتين.
-- يُنفّذ بعد Elixir-Repair-113 و pharmacy114 و Elixir-Pharmacy-115. آمن لإعادة التنفيذ.
-- ارفع واجهة 11.5.0 بعده مباشرة. النتيجة الصحيحة: true | true | true | true
begin;
set local lock_timeout='5s';

-- 1) التنبيهات
create table if not exists pharmacy114.notices(
 id uuid primary key default gen_random_uuid(),
 person uuid not null references auth.users on delete cascade,
 branch uuid not null references elixir_jobs_private.branches12(id) on delete cascade,
 staff uuid references pharmacy114.staff(id) on delete set null,
 kind text not null check(kind in ('planned','changed','cancelled','moved','offer','withdrawn','accepted','declined','claimed','linked','unlinked','left')),
 n int not null default 1, starts timestamptz, ends timestamptz,
 batch text not null, created timestamptz not null default now(), seen boolean not null default false,
 unique(person,staff,kind,batch));
create index if not exists notices_person116 on pharmacy114.notices(person,created desc);
create index if not exists notices_staff116 on pharmacy114.notices(staff);
create index if not exists notices_branch116 on pharmacy114.notices(branch);
alter table pharmacy114.notices enable row level security;
revoke all on pharmacy114.notices from public,anon,authenticated;

-- لا يُنبَّه من قام بالإجراء نفسه، ولا حساب محذوف. الدفعة الواحدة تنبيه واحد بعدد مواعيدها.
create or replace function pharmacy114.tell116(dest uuid,b uuid,s uuid,what text,a timestamptz default null,z timestamptz default null) returns void
language plpgsql security definer set search_path='' as $$
begin
 if dest is null or dest is not distinct from auth.uid() or not exists(select from auth.users where id=dest and deleted_at is null) then return;end if;
 delete from pharmacy114.notices where person=dest and created<now()-interval '90 days';
 insert into pharmacy114.notices as t(person,branch,staff,kind,starts,ends,batch) values(dest,b,s,what,a,z,pg_current_xact_id()::text)
 on conflict(person,staff,kind,batch) do update set n=t.n+1,
  ends=case when excluded.starts<t.starts then excluded.ends else t.ends end,starts=least(t.starts,excluded.starts);
 update elixir_jobs_private.devices96 set queued=true,urgent=urgent or what in ('cancelled','offer'),due=now(),attempts=0 where person=dest;
end $$;
revoke all on function pharmacy114.tell116(uuid,uuid,uuid,text,timestamptz,timestamptz) from public,anon,authenticated;

create or replace function pharmacy114.duty116() returns trigger language plpgsql security definer set search_path='' as $$
declare boss uuid; mate uuid; was uuid; old_sub uuid;
begin
 if new.ends<=now() and (tg_op='INSERT' or old.ends<=now()) then return null;end if;
 select owner into boss from elixir_jobs_private.branches12 where id=new.branch;
 select member into mate from pharmacy114.staff where id=new.worker;
 if tg_op='INSERT' then
  if new.status='planned' then perform pharmacy114.tell116(mate,new.branch,new.worker,'planned',new.starts,new.ends);end if;
  return null;
 end if;
 select member into was from pharmacy114.staff where id=old.worker;
 select member into old_sub from pharmacy114.staff where id=old.substitute;
 if new.status='cancelled' and old.status<>'cancelled' then
  perform pharmacy114.tell116(mate,new.branch,new.worker,'cancelled',new.starts,new.ends);
 elsif new.worker<>old.worker then
  perform pharmacy114.tell116(was,new.branch,old.worker,'moved',old.starts,old.ends);
  if new.worker is not distinct from old.substitute and mate is not distinct from auth.uid() then
   perform pharmacy114.tell116(boss,new.branch,new.worker,'accepted',new.starts,new.ends);
  else
   perform pharmacy114.tell116(mate,new.branch,new.worker,'planned',new.starts,new.ends);
  end if;
 elsif (new.starts,new.ends,new.pay) is distinct from (old.starts,old.ends,old.pay) then
  perform pharmacy114.tell116(mate,new.branch,new.worker,'changed',new.starts,new.ends);
 end if;
 if new.substitute is distinct from old.substitute then
  if old.substitute is not null and old.substitute<>new.worker then
   if old_sub is not distinct from auth.uid() then
    perform pharmacy114.tell116(boss,new.branch,old.substitute,'declined',old.starts,old.ends);
   else
    perform pharmacy114.tell116(old_sub,new.branch,old.substitute,'withdrawn',old.starts,old.ends);
   end if;
  end if;
  if new.substitute is not null then
   perform pharmacy114.tell116((select member from pharmacy114.staff where id=new.substitute),new.branch,new.substitute,'offer',new.starts,new.ends);
  end if;
 end if;
 return null;
end $$;
revoke all on function pharmacy114.duty116() from public,anon,authenticated;
drop trigger if exists duty116 on pharmacy114.duties;
create trigger duty116 after insert or update on pharmacy114.duties for each row execute function pharmacy114.duty116();

create or replace function pharmacy114.staff116() returns trigger language plpgsql security definer set search_path='' as $$
declare boss uuid;
begin
 select owner into boss from elixir_jobs_private.branches12 where id=new.branch;
 if new.candidate is not null and new.candidate is distinct from old.candidate then
  perform pharmacy114.tell116(boss,new.branch,new.id,'claimed');
 end if;
 if new.member is not null and new.member is distinct from old.member then
  perform pharmacy114.tell116(new.member,new.branch,new.id,'linked');
 elsif old.member is not null and new.member is null then
  if old.member is not distinct from auth.uid() or not exists(select from auth.users where id=old.member) then
   perform pharmacy114.tell116(boss,new.branch,new.id,'left');
  else
   perform pharmacy114.tell116(old.member,new.branch,new.id,'unlinked');
  end if;
 end if;
 return null;
end $$;
revoke all on function pharmacy114.staff116() from public,anon,authenticated;
drop trigger if exists staff116 on pharmacy114.staff;
create trigger staff116 after update of member,candidate on pharmacy114.staff for each row execute function pharmacy114.staff116();

-- 2) قراءة التنبيهات، والحذف النهائي لسجل موظف موقوف.
create or replace function pharmacy114.extra116(op text,a jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=elixir_directory_internal.active83(); b uuid; sid uuid; s pharmacy114.staff;
begin
 if me is null or jsonb_typeof(a) is distinct from 'object' or length(a::text)>2500 then raise insufficient_privilege;end if;
 if op='seen' then
  update pharmacy114.notices set seen=true where person=me and not seen and (a->>'id' is null or id=(a->>'id')::uuid);
 elsif op='remove' then
  b:=(a->>'branch')::uuid;sid:=(a->>'staff')::uuid;
  perform 1 from elixir_jobs_private.branches12 where id=b and owner=me for update;
  if not found then raise insufficient_privilege;end if;
  select * into s from pharmacy114.staff where id=sid and branch=b for update;
  if not found then raise insufficient_privilege;end if;
  if s.active then raise sqlstate 'PT409';end if;
  update pharmacy114.duties set previous=null where branch=b and previous=sid;
  update pharmacy114.duties set substitute=null where branch=b and substitute=sid;
  delete from pharmacy114.staff where id=sid;
  return '{}'::jsonb;
 end if;
 return coalesce((select jsonb_agg(x) from (
  select t.id,t.kind,t.n,t.starts,t.ends,t.created,t.seen,br.title,br.owner=me as own,
   case when br.owner=me then st.label end as who
  from pharmacy114.notices t join elixir_jobs_private.branches12 br on br.id=t.branch left join pharmacy114.staff st on st.id=t.staff
  where t.person=me and t.created>now()-interval '60 days' order by t.seen,t.created desc limit 40) x),'[]');
end $$;
revoke all on function pharmacy114.extra116(text,jsonb) from public,anon,authenticated;

create or replace function public.elixir_pharmacy114(op text,args jsonb) returns jsonb language sql security definer set search_path='' as $$
 select case when op in ('notices','seen','remove') then pharmacy114.extra116(op,args) else pharmacy114.run(op,args) end
$$;
revoke all on function public.elixir_pharmacy114(text,jsonb) from public,anon;
grant execute on function public.elixir_pharmacy114(text,jsonb) to authenticated;

-- المناوبة الملغاة تبقى ظاهرة للصيدلي بحالة «ملغاة» بدل أن تختفي.
do $$
declare src text:=replace(pg_get_functiondef('pharmacy114.run(text,jsonb)'::regprocedure),chr(13),'');
 old_part text:='(y.worker=x.id or y.substitute=x.id) and y.status<>''cancelled''';
begin
 if position('(y.worker=x.id or (y.substitute=x.id' in src)=0 then
  if position(old_part in src)=0 then raise exception 'نص دالة الصيدليات مختلف عن المتوقع. لم يتغير شيء.';end if;
  execute replace(src,old_part,'(y.worker=x.id or (y.substitute=x.id and y.status<>''cancelled''))');
 end if;
end $$;

-- 3) عدد تنبيهات الفريق داخل النبضة نفسها، دون طلب إضافي.
create or replace function pharmacy114.stamp116(p uuid) returns text language sql stable set search_path='' as $$
 select concat_ws('/',count(*) filter(where not seen),extract(epoch from max(created))) from pharmacy114.notices where person=p
$$;
revoke all on function pharmacy114.stamp116(uuid) from public,anon,authenticated;
do $$
declare src text:=replace(pg_get_functiondef('elixir_directory_internal.pulse83()'::regprocedure),chr(13),'');
 old_part text:='  ''relief'',(';
begin
 if position('stamp116' in src)=0 then
  if position(old_part in src)=0 then raise exception 'نفّذ Elixir-Repair-113.sql أولاً. لم يتغير شيء.';end if;
  execute replace(src,old_part,'  ''team'',pharmacy114.stamp116(me),'||chr(10)||old_part);
 end if;
end $$;

-- 4) إصدار الوثيقتين 10.1. يُطلب من كل عضو الموافقة مرة واحدة عند دخوله التالي.
create or replace function elixir_directory_internal.enforce760() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.raw_app_meta_data->>'provider'='email' and new.invited_at is null then
  if new.raw_user_meta_data->>'policy760' in ('10.0','10.1') and new.raw_user_meta_data->>'terms10'=new.raw_user_meta_data->>'policy760' then
   insert into elixir_directory_internal.receipts10(person,edition) values(new.id,new.raw_user_meta_data->>'policy760');
  elsif new.raw_user_meta_data->>'policy760'='7.6' then
   insert into elixir_directory_internal.accept760(user_id,policy) values(new.id,'7.6');
  else raise exception 'acceptance required';end if;
 end if;
 return new;
end $$;
do $$
declare f regprocedure; src text; done int:=0;
 check_old text:='args->>''privacy'' is distinct from ''10.0'' or args->>''terms'' is distinct from ''10.0''';
 save_old text:='insert into elixir_directory_internal.receipts10(person) values(me) on conflict do nothing;';
 read_old text:='person=p and edition=''10.0''';
begin
 for f in select p.oid::regprocedure from pg_proc p where p.proname='elixir_rights10' and position('receipts10' in p.prosrc)>0 loop
  src:=replace(pg_get_functiondef(f),chr(13),'');
  if position('edition=''10.1''' in src)=0 then
   if position(check_old in src)=0 or position(save_old in src)=0 or position(read_old in src)=0 then raise exception 'نص دالة الحقوق مختلف عن المتوقع. لم يتغير شيء.';end if;
   src:=replace(src,check_old,'args->>''privacy'' is distinct from ''10.1'' or args->>''terms'' is distinct from ''10.1''');
   src:=replace(src,save_old,'insert into elixir_directory_internal.receipts10(person,edition) values(me,''10.1'') on conflict(person) do update set edition=excluded.edition,agreed=now() where receipts10.edition<>excluded.edition;');
   execute replace(src,read_old,'person=p and edition=''10.1''');
  end if;
  done:=done+1;
 end loop;
 if done<>1 then raise exception 'تعذر تحديد دالة الحقوق. لم يتغير شيء.';end if;
end $$;
notify pgrst,'reload schema';
commit;

select (select count(*)=2 from pg_trigger where tgname in ('duty116','staff116') and tgenabled='O') as "التنبيهات",
 position('extra116' in pg_get_functiondef('public.elixir_pharmacy114(text,jsonb)'::regprocedure))>0 as "حذف السجل",
 position('stamp116' in pg_get_functiondef('elixir_directory_internal.pulse83()'::regprocedure))>0 as "النبضة",
 exists(select from pg_proc where proname='elixir_rights10' and position('edition=''10.1''' in prosrc)>0) as "الوثيقتان";
