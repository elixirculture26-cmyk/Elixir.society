create function public.elixir_copy_day112() returns date language sql security definer set search_path='' as $$
 select (max(copied_at) at time zone 'Asia/Damascus')::date from elixir_archive.materials
$$;
revoke all on function public.elixir_copy_day112() from public;
grant execute on function public.elixir_copy_day112() to anon,authenticated;
