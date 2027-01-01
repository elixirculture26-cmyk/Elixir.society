create function public.elixir_health112() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.elixir_admins a join auth.users u on u.id=a.user_id where a.user_id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())) then raise insufficient_privilege;end if;
 return jsonb_build_object('checked',now(),'activity',greatest((select max(day) from elixir_watch.activity),(select max(added) from elixir_editorial.items)),
 'marked',(select count(*) from elixir_editorial.items where stage='archived'),
 'watch',(select max(last_run) from elixir_watch.health),
 'jobs',(select jsonb_agg(to_jsonb(w) order by week desc) from (
 select date_trunc('week',start_time at time zone 'Asia/Damascus')::date week,count(*) filter(where status='succeeded') good,count(*) filter(where status='failed') failed
 from cron.job_run_details join cron.job using(jobid) where jobname like 'elixir-%' and start_time>now()-interval '28 days' group by 1 order by 1 desc limit 4) w));
end $$;
revoke all on function public.elixir_health112() from public,anon;
grant execute on function public.elixir_health112() to authenticated;
create function public.elixir_live112() returns boolean language sql security definer set search_path='' as $$
 select exists(select 1 from elixir_watch.health)
$$;
revoke all on function public.elixir_live112() from public;
grant execute on function public.elixir_live112() to anon,authenticated;
