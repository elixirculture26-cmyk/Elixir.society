create or replace function public.elixir_sender96(op text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg elixir_jobs_private.dispatch96%rowtype; batch jsonb; x jsonb;
begin
 if op='take' then
  update elixir_jobs_private.dispatch96 set ticket=null,last_run=now() where ticket=(args->>'ticket')::uuid and until_at>now() returning * into cfg;
  if not found then raise insufficient_privilege;end if;
  if cfg.pub is null then
   cfg.pub:=args->>'publicKey';
   select vault.create_secret(args->>'privateKey','elixir_vapid96') into cfg.secret;
   update elixir_jobs_private.dispatch96 set pub=cfg.pub,secret=cfg.secret where singleton;
  end if;
  delete from elixir_jobs_private.devices96 d using auth.users u where u.id=d.person and (u.deleted_at is not null or u.banned_until>now() or u.email_confirmed_at is null);
  with pick as (select id from elixir_jobs_private.devices96 where (queued or cardinality(offers)>0) and due<=now() order by urgent desc,due limit 20 for update skip locked),
  lease as (update elixir_jobs_private.devices96 d set due=now()+interval '2 minutes',attempts=attempts+1 where d.id in (select id from pick) returning d.*)
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'sub',sub,'due',due,'queued',queued,'matches',case when not queued then elixir_jobs_private.matches96(person,offers) end)),'[]') into batch from lease;
  return jsonb_build_object('batch',batch,'publicKey',cfg.pub,'privateKey',(select decrypted_secret from vault.decrypted_secrets where id=cfg.secret));
 elsif op='done' then
  for x in select value from jsonb_array_elements(args) loop
   if x->>'status'='gone' then
    delete from elixir_jobs_private.devices96 where id=(x->>'id')::uuid;
   else
    update elixir_jobs_private.devices96 set queued=false,urgent=false,offers='{}',attempts=0,delivered=case when x->>'status'='sent' then now() else delivered end
    where id=(x->>'id')::uuid and due=(x->>'due')::timestamptz and (attempts>=4 or x->>'status'<>'retry');
   end if;
  end loop;
  return 'true';
 end if;
 raise insufficient_privilege;
end $$;
revoke all on function public.elixir_sender96(text,jsonb) from public,anon,authenticated;
grant execute on function public.elixir_sender96(text,jsonb) to service_role;
