create function public.elixir_live112() returns boolean language sql security definer set search_path='' as $$
 select count(*)>=0 from (select 1 from elixir_archive.materials limit 1) t
$$;
revoke all on function public.elixir_live112() from public;
grant execute on function public.elixir_live112() to anon,authenticated;
