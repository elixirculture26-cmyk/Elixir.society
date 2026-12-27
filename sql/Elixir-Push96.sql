create extension if not exists pg_cron;
create extension if not exists pg_net;
create table elixir_jobs_private.devices96(
 id uuid primary key default gen_random_uuid(),person uuid not null references auth.users on delete cascade,
 endpoint text unique not null, sub jsonb not null,queued boolean default false,urgent boolean default false,
 offers uuid[] default '{}', attempts integer default 0, due timestamptz default now(),delivered timestamptz);
create index devices96_user on elixir_jobs_private.devices96(person);
create table elixir_jobs_private.dispatch96(singleton boolean primary key default true check(singleton),
 pub text,secret uuid,ticket uuid,until_at timestamptz,last_call bigint,last_run timestamptz);
insert into elixir_jobs_private.dispatch96 default values;
alter table elixir_jobs_private.devices96 enable row level security;
alter table elixir_jobs_private.dispatch96 enable row level security;
revoke all on elixir_jobs_private.devices96,elixir_jobs_private.dispatch96 from public,anon,authenticated;

create function public.elixir_push96(op text,args jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=elixir_directory_internal.active83(); ep text:=args->>'endpoint'; device uuid;
begin
 if me is null then raise insufficient_privilege;end if;
 if op='key' then return jsonb_build_object('key',(select pub from elixir_jobs_private.dispatch96));end if;
 if coalesce(length(ep),0) not between 40 and 1800 then raise exception 'invalid';end if;
 if op='enable' then
  if length(args::text)>2600 or ep !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com|[a-z0-9-]+[.]notify[.]windows[.]com)/[a-zA-Z0-9_:/=.?&%+-]+$'
    or coalesce(args#>>'{keys,p256dh}','') !~ '^[A-Za-z0-9_-]{87}$' or coalesce(args#>>'{keys,auth}','') !~ '^[A-Za-z0-9_-]{22}$' then raise exception 'invalid subscription';end if;
  perform pg_advisory_xact_lock(696,hashtext(me::text));
  if (select count(*) from elixir_jobs_private.devices96 where person=me and endpoint<>ep)>=6 then raise exception 'device limit';end if;
  insert into elixir_jobs_private.devices96(person,endpoint,sub,queued) values(me,ep,args,true)
   on conflict(endpoint) do update set id=gen_random_uuid(),person=me,sub=args,queued=true,urgent=false,offers='{}',attempts=0,due=now(),delivered=null;
 elsif op='disable' then
  delete from elixir_jobs_private.devices96 where person=me and endpoint=ep;
 elsif op='test' then
  update elixir_jobs_private.devices96 set queued=true,due=now(),attempts=0 where person=me and endpoint=ep and (delivered is null or delivered<now()-interval '30 seconds');
 elsif op is distinct from 'status' then raise exception 'unknown';end if;
 return jsonb_build_object('enabled',exists(select from elixir_jobs_private.devices96 where person=me and endpoint=ep));
end $$;
revoke all on function public.elixir_push96(text,jsonb) from public,anon;
grant execute on function public.elixir_push96(text,jsonb) to authenticated;

create function elixir_jobs_private.queue96() returns trigger language plpgsql security definer set search_path='' as $$
declare dest uuid; fast boolean:=false; offer uuid;
begin
 case tg_table_name
 when 'dm757' then dest:=new.recipient;
 when 'support764' then if new.staff then dest:=new.owner_id;end if;
 when 'links94' then dest:=case when new.state='pending' then new.recipient else new.sender end;
 when 'badges94' then if new.state<>'pending' then dest:=new.person;end if;
 when 'relief87' then dest:=new.unseen;fast:=new.urgent;
 when 'applications' then
   if not new.received then select owner_id into dest from public.elixir_posts where id=new.job;
   elsif not new.seen then dest:=new.person;end if;
 when 'elixir_posts' then
   if new.status='approved' and new.route_code in ('full_time','part_time','shift','internship') then offer:=new.id;end if;
   if tg_op='UPDATE' and new.status in ('approved','rejected') then dest:=new.owner_id;end if;
 when 'items' then
   if new.stage='published' and new.entry->>'kind' in ('job','shift') then offer:=new.id;end if;
 end case;
 if dest is not null then
  update elixir_jobs_private.devices96 set queued=true,urgent=urgent or fast,due=now(),attempts=0 where person=dest;
 end if;
 if offer is not null then
  update elixir_jobs_private.devices96 d set offers=array_append(d.offers,offer),due=now(),attempts=0
   where not offer=any(d.offers) and exists(select from elixir_jobs_private.preferences84 p where p.person=d.person and p.prefs->>'alerts'='true');
 end if;
 return new;
end $$;
revoke all on function elixir_jobs_private.queue96() from public,anon,authenticated;
create trigger push96 after insert on elixir_directory_internal.dm757 for each row execute function elixir_jobs_private.queue96();
create trigger push96 after insert on elixir_directory_internal.support764 for each row execute function elixir_jobs_private.queue96();
create trigger push96 after insert or update of state on elixir_jobs_private.links94 for each row execute function elixir_jobs_private.queue96();
create trigger push96 after insert or update of state on elixir_jobs_private.badges94 for each row execute function elixir_jobs_private.queue96();
create trigger push96 after insert or update of state on elixir_jobs_private.relief87 for each row execute function elixir_jobs_private.queue96();
create trigger push96 after insert or update of stage,confirmed_at,cancelled_at on elixir_jobs_private.applications for each row execute function elixir_jobs_private.queue96();
create trigger push96 after insert or update of status on public.elixir_posts for each row execute function elixir_jobs_private.queue96();
create trigger push96 after insert or update of stage on elixir_editorial.items for each row execute function elixir_jobs_private.queue96();

create function elixir_jobs_private.tick96() returns void language plpgsql security definer set search_path='' as $$
declare nonce uuid:=gen_random_uuid(); req bigint;
begin
 update elixir_jobs_private.dispatch96 set ticket=nonce,until_at=now()+interval '55 seconds'
 where (ticket is null or until_at<now()) and (pub is null or exists(select from elixir_jobs_private.devices96 where (queued or cardinality(offers)>0) and due<=now()));
 if not found then return;end if;
 select net.http_post(url:='https://gndjvrdmnscqhpnzbgeh.supabase.co/functions/v1/elixir-push96',
  headers:=jsonb_build_object('Content-Type','application/json','x-dispatch',nonce),body:='{}',timeout_milliseconds:=30000) into req;
 update elixir_jobs_private.dispatch96 set last_call=req;
end $$;
revoke all on function elixir_jobs_private.tick96() from public,anon,authenticated;
create function elixir_jobs_private.matches96(uid uuid,ids uuid[]) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('prefs',p.prefs,'profile',jsonb_build_object('skills',u.raw_user_meta_data#>>'{elixir_profile75,skills}','experience',u.raw_user_meta_data#>>'{elixir_profile75,experience}','city',u.raw_user_meta_data->>'elixir_city'),
 'busy',(select coalesce(jsonb_agg(jsonb_build_array(t.a at time zone 'Asia/Damascus',t.b at time zone 'Asia/Damascus')),'[]')
 from (select s.starts a,s.ends b from elixir_jobs_private.applications ap join elixir_jobs_private.slots s on s.job=ap.job
 where ap.person=uid and ap.stage='accepted' and ap.confirmed_at is not null and ap.cancelled_at is null and s.ends>now()
 union all select starts,ends from elixir_jobs_private.relief87 where worker=uid and state='accepted' and ends>now()) t),
 'offers',(select coalesce(jsonb_agg(to_jsonb(x)||jsonb_build_object('terms',coalesce(t.terms,'{}'))),'[]') from (
 select i.id,i.entry->>'kind' kind,i.entry->>'title' title,i.entry->>'area' area,i.entry->>'summary' body,null::timestamp starts,null::timestamp ends,null::text contract
 from elixir_editorial.items i where i.id=any(ids) and i.stage='published' and i.expires>=(now() at time zone 'Asia/Damascus')::date
 and coalesce(nullif(i.entry->>'closing',''),'9999-12-31')>=to_char(now() at time zone 'Asia/Damascus','YYYY-MM-DD')
 union all
 select j.id,case when j.route_code='shift' then 'shift' else 'job' end,split_part(j.body,E'\n',1),split_part(j.body,E'\n',3),j.body,
 s.starts at time zone 'Asia/Damascus',s.ends at time zone 'Asia/Damascus',j.route_code
 from public.elixir_posts j left join elixir_jobs_private.slots s on s.job=j.id
 where j.id=any(ids) and j.status='approved' and j.owner_id<>uid and (s.starts>now() or (s.starts is null and j.created_at>=now()-interval '14 days'))
 and not exists(select from elixir_jobs_private.applications ap where ap.job=j.id and ap.stage='accepted' and ap.cancelled_at is null)
 and not exists(select from elixir_directory_internal.blocks757 where (owner_id=uid and peer=j.owner_id) or (peer=uid and owner_id=j.owner_id))) x
 left join elixir_jobs_private.terms86 t on t.ref=x.id where not x.id=any(p.seen)))
 from elixir_jobs_private.preferences84 p join auth.users u on u.id=p.person where p.person=uid and p.prefs->>'alerts'='true'
$$;
revoke all on function elixir_jobs_private.matches96(uuid,uuid[]) from public,anon,authenticated;

create function public.elixir_sender96(op text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg elixir_jobs_private.dispatch96%rowtype; batch jsonb; x jsonb;
begin
 if op='take' then
  update elixir_jobs_private.dispatch96 set ticket=null,last_run=now() where ticket=(args->>'ticket')::uuid and until_at>now() returning * into cfg;
  if not found then raise insufficient_privilege;end if;
  if cfg.pub is null then
   cfg.pub:=args->>'publicKey';
   select vault.create_secret(args->>'privateKey','elixir_vapid96') into cfg.secret;
   update elixir_jobs_private.dispatch96 set pub=cfg.pub,secret=cfg.secret;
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
