create trigger require_copy112 before delete on elixir_editorial.items for each row execute function continuity112.guard();
create function public.elixir_continuity112() returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
begin
 if not exists(select from public.elixir_admins a join auth.users u on u.id=a.user_id where a.user_id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())) then raise insufficient_privilege;end if;
 return jsonb_build_object(
 'checked',now(),'activity',greatest((select max(day) from elixir_watch.activity),(select max(added) from elixir_editorial.items)),
 'last',(select max(started) from continuity112.runs where result='ok'),
 'state',(select case when result='pending' and started<now()-interval '10 minutes' then 'failed' else result end from continuity112.runs order by started desc limit 1),
 'transfer',(select max(confirmed) from continuity112.receipts r join elixir_editorial.items i on i.id::text=r.item where i.stage='archived'),
 'total',(select total from continuity112.runs where kind='weekly' and result='ok' order by started desc limit 1),
 'guard',exists(select from pg_trigger where tgrelid='elixir_editorial.items'::regclass and tgname='require_copy112' and tgenabled in ('O','A')),
 'jobs',(select count(*) from cron.job where active and jobname in ('elixir-backup112','elixir-confirm112','elixir-transfer112')),
 'waiting',(select count(*) from elixir_editorial.items i where stage='archived' and not exists(select from continuity112.receipts where item=i.id::text and version=encode(sha256(convert_to(to_jsonb(i)::text,'UTF8')),'hex'))),
 'backup',(select max(started) from continuity112.runs where kind='weekly' and result='ok'),
 'weeks',(select jsonb_agg(to_jsonb(w) order by week desc) from (
 select date_trunc('week',started at time zone 'Asia/Damascus')::date week,count(*) filter(where result='ok') good,count(*) filter(where result='failed') failed,max(total) filter(where kind='weekly' and result='ok') copies
 from continuity112.runs group by 1 order by 1 desc limit 4) w));
end $$;
revoke all on function public.elixir_continuity112() from public,anon;
grant execute on function public.elixir_continuity112() to authenticated;
select cron.schedule('elixir-confirm112','*/5 * * * *','select continuity112.collect()');
select cron.schedule('elixir-transfer112','15 2 * * *','select continuity112.send(''daily'')');
select cron.schedule('elixir-backup112','40 2 * * 1','select continuity112.send(''weekly'')');
