create or replace function public.elixir_copy_day112() returns date language sql security definer set search_path='' as $$
 select (greatest((select max(copied_at) from elixir_archive.materials),(select max(received) from continuity112.copies)) at time zone 'Asia/Damascus')::date
$$;
