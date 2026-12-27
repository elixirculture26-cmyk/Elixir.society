create function public.elixir_stop96() returns void language plpgsql security definer set search_path='' as $$
begin
 delete from elixir_jobs_private.devices96 where person=auth.uid();
end $$;
revoke all on function public.elixir_stop96() from public,anon;
grant execute on function public.elixir_stop96() to authenticated;
select cron.schedule('elixir-delivery96','* * * * *','select elixir_jobs_private.tick96()');
notify pgrst,'reload schema';
