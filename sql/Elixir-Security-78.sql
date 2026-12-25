-- Elixir 7.8 | إصلاح أمني. نفّذه بعد Elixir-Calendar.sql بصلاحية مالك المشروع.
-- يمكن تكرار تنفيذه، ولا يغيّر أي منشور موجود.
--  1) الخادم يحدد اسم كاتب المنشور من الحساب، ويتجاهل الاسم المرسل من المتصفح.
--  2) تُمنع الأسماء التي تنتحل صفة الإدارة أو المنصة.
--  3) يرى المدير وحده الحساب الحقيقي صاحب كل منشور.
begin;
do $$ begin
 if to_regclass('public.elixir_posts') is null or to_regclass('public.elixir_admins') is null then
  raise exception 'Select the original Elixir project first.';
 end if;
end $$;

create schema if not exists elixir_security;
revoke all on schema elixir_security from public,anon,authenticated;
grant usage on schema elixir_security to authenticated;

create or replace function elixir_security.reserved_name(name text) returns boolean
language sql immutable set search_path='' as $$
 with n as (
  select regexp_replace(
   translate(lower(normalize(coalesce(name,''),NFKC)),'أإآٱى','ااااي'),
   '[^a-z0-9ء-غف-ي]','','g') as v
 )
 select v ~ 'elixir|[اآ]لي?كسير'
     or v ~ '^(ال)?(ادار[ةه]|مشرف[ةه]?|مدير(الموقع|المنصة|المنصه)|الدعمالفني|فريقالدعم)$'
     or v ~ '^(ال)?ادار[ةه](الموقع|المنص[ةه]|المجتمع)'
     or v ~ '^(the)?(admin|administrator|administration|moderator|support|supportteam)$'
 from n
$$;
revoke all on function elixir_security.reserved_name(text) from public,anon,authenticated;

create or replace function elixir_security.set_author() returns trigger
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); nm text;
begin
 if me is null then return new; end if; -- SQL Editor / service jobs
 select left(trim(u.raw_user_meta_data->>'display_name'),80) into nm from auth.users u
  where u.id=me and u.email_confirmed_at is not null and u.deleted_at is null
   and (u.banned_until is null or u.banned_until<=now());
 if not found then raise exception 'confirmed user required' using errcode='42501'; end if;
 if coalesce(nm,'')='' or position('@' in nm)>0 or elixir_security.reserved_name(nm) then
  raise exception 'display name not allowed' using errcode='PT422';
 end if;
 new.owner_id:=me;
 new.author:=nm;
 return new;
end $$;
revoke all on function elixir_security.set_author() from public,anon,authenticated;
drop trigger if exists elixir_author_78 on public.elixir_posts;
create trigger elixir_author_78 before insert on public.elixir_posts
 for each row execute function elixir_security.set_author();

create or replace function elixir_security.owners(ids uuid[])
returns table(id uuid, owner uuid, account_name text)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.elixir_admins a where a.user_id=auth.uid()) then
  raise exception 'admin only' using errcode='42501';
 end if;
 if cardinality(ids)>200 then raise exception 'too many ids'; end if;
 return query select p.id,p.owner_id,left(u.raw_user_meta_data->>'display_name',80)
  from public.elixir_posts p left join auth.users u on u.id=p.owner_id where p.id=any(ids);
end $$;
revoke all on function elixir_security.owners(uuid[]) from public,anon,authenticated;
grant execute on function elixir_security.owners(uuid[]) to authenticated;

create or replace function public.elixir_post_owners78(ids uuid[])
returns table(id uuid, owner uuid, account_name text)
language sql stable security invoker set search_path='' as $$ select * from elixir_security.owners(ids) $$;
revoke all on function public.elixir_post_owners78(uuid[]) from public,anon,authenticated;
grant execute on function public.elixir_post_owners78(uuid[]) to authenticated;

notify pgrst,'reload schema';
commit;
select has_function_privilege('anon','public.elixir_post_owners78(uuid[])','execute') as guest_access_must_be_false,
 exists(select 1 from pg_trigger where tgname='elixir_author_78') as author_guard_must_be_true;
