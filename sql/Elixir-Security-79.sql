-- Elixir 7.9 | نفّذه بعد Elixir-Security-78.sql. يمكن تكرار تنفيذه.
--  1) يمنع الأسماء المنتحلة للإدارة في الحساب نفسه، فتختفي من الرسائل والدليل أيضاً.
--  2) يصلح حد النشر: نشر أكثر من 5 مواعيد عمل دفعة واحدة كان يُرفض دائماً.
--  3) يفحص الخادم روابط مصادر الجمع، ولا يكتفي بفحص المتصفح.
begin;
do $$ begin
 if to_regprocedure('elixir_security.reserved_name(text)') is null then raise exception 'Run Elixir-Security-78.sql first'; end if;
 if to_regclass('elixir_guard77.quota') is null or to_regclass('elixir_editorial.sources760') is null then raise exception 'Wrong project'; end if;
end $$;

create or replace function elixir_security.guard_account_name() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.raw_user_meta_data->>'display_name' is not distinct from old.raw_user_meta_data->>'display_name' then return new; end if;
 if elixir_security.reserved_name(new.raw_user_meta_data->>'display_name')
  and not exists(select 1 from public.elixir_admins a where a.user_id=new.id) then
  raise exception 'display name not allowed' using errcode='22023';
 end if;
 return new;
end $$;
revoke all on function elixir_security.guard_account_name() from public,anon,authenticated;
drop trigger if exists elixir_name_79 on auth.users;
create trigger elixir_name_79 before insert or update of raw_user_meta_data on auth.users
 for each row execute function elixir_security.guard_account_name();

create or replace function elixir_guard77.guard() returns trigger
language plpgsql security definer set search_path='' as $function$
declare n int; t timestamptz:=clock_timestamp();
begin
 if tg_table_name='elixir_posts' then
  if char_length(new.body)>3000 or char_length(new.author)>80 then raise exception 'invalid length' using errcode='22001'; end if;
  if auth.uid() is not null then
   -- مواعيد العمل تُنشر دفعة واحدة (حتى 30) عبر دالة الوظائف فقط، فتُحسب عملية نشر واحدة.
   if new.route_code in ('shift','full_time','part_time','internship') then
    if current_setting('elixir.job_batch',true)=txid_current()::text then return new; end if;
    perform set_config('elixir.job_batch',txid_current()::text,true);
   end if;
   insert into elixir_guard77.quota as q values(new.owner_id,t,1)
   on conflict(owner_id) do update set since_time=case when q.since_time<=t-interval '1 minute' then t else q.since_time end,used=case when q.since_time<=t-interval '1 minute' then 1 else q.used+1 end returning used into n;
   if n>5 then raise exception 'Please wait' using errcode='PT429'; end if;
  end if;
 elsif tg_table_name='photos756' then
  if new.jpeg is null or octet_length(new.jpeg) not between 16 and 24576 or substr(new.jpeg,1,3)<>decode('ffd8ff','hex') or substr(new.jpeg,octet_length(new.jpeg)-1,2)<>decode('ffd9','hex') then raise exception 'invalid image' using errcode='22023'; end if;
 end if;
 return new;
end $function$;
revoke all on function elixir_guard77.guard() from public,anon,authenticated;

alter table elixir_editorial.sources760 drop constraint if exists public_https_79;
alter table elixir_editorial.sources760 add constraint public_https_79 check (
 url ~ '^https://[a-z0-9.-]+[.][a-z]{2,}/[^?#[:space:]]*$' and url !~ '^https://[^/]*[.](local|internal|localhost)/'
) not valid;
commit;

-- حسابات موجودة تحمل اسماً محجوزاً. النتيجة المتوقعة: لا صفوف، أو حساب المدير فقط.
select u.id, u.raw_user_meta_data->>'display_name' as display_name, exists(select 1 from public.elixir_admins a where a.user_id=u.id) as is_admin
from auth.users u where elixir_security.reserved_name(u.raw_user_meta_data->>'display_name');
