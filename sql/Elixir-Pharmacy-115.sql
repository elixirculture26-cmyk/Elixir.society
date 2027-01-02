-- Elixir 11.4.6: إصلاحات إدارة فريق الصيدلية. يُنفّذ بعد pharmacy114.sql. آمن لإعادة التنفيذ.
-- النتيجة الصحيحة: true | true | true
begin;
set local lock_timeout='5s';

-- 1) كان وجود بديل سابق يمنع حذف حساب صاحب الصيدلية. نؤجل الفحص إلى نهاية الحذف.
alter table pharmacy114.duties drop constraint if exists duties_branch_previous_fkey;
alter table pharmacy114.duties drop constraint if exists duties_branch_substitute_fkey;
alter table pharmacy114.duties add constraint duties_branch_previous_fkey foreign key(branch,previous) references pharmacy114.staff(branch,id) deferrable initially deferred;
alter table pharmacy114.duties add constraint duties_branch_substitute_fkey foreign key(branch,substitute) references pharmacy114.staff(branch,id) deferrable initially deferred;

-- 2) لا تُجدول مناوبة داخلية فوق وردية بديل مثبّتة للعضو نفسه.
do $$
declare src text:=pg_get_functiondef('pharmacy114.run(text,jsonb)'::regprocedure);
 old_part text:='   then raise sqlstate ''PT409'';end if;'||chr(10)||'   if op=''replace'' and s.member is not null then';
 new_part text:='    or exists(select from elixir_jobs_private.relief87 r where r.worker=s.member and r.state=''accepted'' and r.starts<u and r.ends>t)'||chr(10)||old_part;
begin
 src:=replace(src,chr(13),'');
 if position('elixir_jobs_private.relief87 r' in src)=0 then
  if position(old_part in src)=0 then raise exception 'نص دالة الصيدليات مختلف عن المتوقع. لم يتغير شيء.';end if;
  execute replace(src,old_part,new_part);
 end if;
end $$;

-- 3) والعكس: لا يقبل العضو وردية بديل فوق مناوبته الداخلية.
create or replace function pharmacy114.guard115() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state='accepted' and old.state is distinct from 'accepted' then
  perform pg_advisory_xact_lock(114,hashtext(new.worker::text));
  if exists(select from pharmacy114.duties y join pharmacy114.staff x on x.id=y.worker
   where x.member=new.worker and y.status not in ('cancelled','absent') and y.starts<new.ends and y.ends>new.starts)
  then raise sqlstate 'PT409' using message='conflict';end if;
 end if;
 return new;
end $$;
revoke all on function pharmacy114.guard115() from public,anon,authenticated;
drop trigger if exists guard115 on elixir_jobs_private.relief87;
create trigger guard115 before update of state on elixir_jobs_private.relief87 for each row execute function pharmacy114.guard115();
commit;

select (select count(*)=2 from pg_constraint where conrelid='pharmacy114.duties'::regclass and condeferred) as "حذف الحساب",
 position('elixir_jobs_private.relief87 r' in pg_get_functiondef('pharmacy114.run(text,jsonb)'::regprocedure))>0 as "تداخل المناوبات",
 exists(select from pg_trigger where tgname='guard115' and tgenabled='O') as "تداخل البديل";
