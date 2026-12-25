-- Elixir v3. Run in the SAME Supabase project as elixir_posts.
-- Read-only directory, no signup trigger and no changes to existing rows.
begin;
do $$
begin
 if to_regclass('public.elixir_admins') is null or to_regclass('public.elixir_posts') is null then
  raise exception 'Select the original Elixir project with elixir_admins and elixir_posts.';
 end if;
end $$;
create schema if not exists elixir_directory_internal;
revoke all on schema elixir_directory_internal from public, anon, authenticated;
grant usage on schema elixir_directory_internal to authenticated;
create or replace function elixir_directory_internal.members_v3()
returns table(display_name text, profession text, city text, is_me boolean, hidden boolean)
language sql stable security definer set search_path = ''
as $$
 with viewer as (
   select a.id, exists(select 1 from public.elixir_admins e where e.user_id=a.id) as manager
   from auth.users a where a.id=auth.uid() and a.email_confirmed_at is not null
   and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now())
 ), eligible as (
   select u.id, u.created_at, u.raw_user_meta_data as meta,
   u.id=v.id as own, v.manager,
   coalesce(u.raw_user_meta_data->>'elixir_visibility','members') <> 'members' as secret
   from auth.users u cross join viewer v
   where u.email_confirmed_at is not null and u.deleted_at is null
   and (u.banned_until is null or u.banned_until<=now())
 )
 select case when secret and not own then 'عضو خاص'
             when nullif(trim(meta->>'display_name'),'') is null or position('@' in (meta->>'display_name'))>0
                  or jsonb_typeof(meta->'display_name') is distinct from 'string' then 'عضو Elixir'
             else left(trim(meta->>'display_name'),80) end,
        case when secret and not own then '' else left(coalesce(meta->>'elixir_profession',''),80) end,
        case when secret and not own then '' else left(coalesce(meta->>'elixir_city',''),60) end,
        own, secret
 from eligible where own or manager or not secret
 order by own desc,created_at desc,id
$$;
revoke all on function elixir_directory_internal.members_v3() from public,anon,authenticated;
grant execute on function elixir_directory_internal.members_v3() to authenticated;
create or replace function public.elixir_members_v3()
returns table(display_name text, profession text, city text, is_me boolean, hidden boolean)
language sql stable security invoker set search_path = ''
as $$ select * from elixir_directory_internal.members_v3() $$;
revoke all on function public.elixir_members_v3() from public,anon,authenticated;
grant execute on function public.elixir_members_v3() to authenticated;
notify pgrst,'reload schema';
commit;
select count(*) as confirmed_active_accounts from auth.users
where email_confirmed_at is not null and deleted_at is null and (banned_until is null or banned_until<=now());
