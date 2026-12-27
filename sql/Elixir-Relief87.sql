create table elixir_jobs_private.relief87(
 id uuid primary key default gen_random_uuid(),
 host uuid not null references auth.users on delete cascade,
 worker uuid not null references auth.users on delete cascade,
 starts timestamptz not null, ends timestamptz not null,
 area text not null, location text not null, pay numeric not null, currency text not null,
 urgent boolean not null, state text not null default 'pending',
 unseen uuid, changed timestamptz not null default now(), created timestamptz not null default now(),
 check(host<>worker and starts<ends and pay>0 and currency in ('USD','SYP')),
 check(state in ('pending','accepted','declined','cancelled'))
);
create index relief_host87 on elixir_jobs_private.relief87(host,ends);
create index relief_worker87 on elixir_jobs_private.relief87(worker,ends);
alter table elixir_jobs_private.relief87 enable row level security;
revoke all on elixir_jobs_private.relief87 from public,anon,authenticated;

-- Share the existing jobs confirmation lock. Adjacent shifts are allowed.
create function elixir_jobs_private.guard87() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.stage='accepted' and new.confirmed_at is not null and new.cancelled_at is null then
  perform pg_advisory_xact_lock(601,hashtext(new.person::text));
  if exists(select from elixir_jobs_private.relief87 r join elixir_jobs_private.slots s on s.job=new.job
    where r.worker=new.person and r.state='accepted' and r.starts<s.ends and r.ends>s.starts)
    then raise exception 'conflict' using errcode='PT409';end if;
 end if;
 return new;
end $$;
revoke all on function elixir_jobs_private.guard87() from public,anon,authenticated;
create trigger guard87 before insert or update of stage,confirmed_at on elixir_jobs_private.applications
 for each row execute function elixir_jobs_private.guard87();

create function elixir_jobs_private.available87(h uuid,z text,a timestamptz,b timestamptz)
returns table(person uuid,display text,priority int) language sql stable security definer set search_path='' as $$
 with times as (select a at time zone 'Asia/Damascus' st,b at time zone 'Asia/Damascus' en)
 select p.person,left(u.raw_user_meta_data->>'display_name',80),
  (case when lower(z)=any(regexp_split_to_array(lower(p.prefs->>'areas'),'[[:space:]]*[,،;؛][[:space:]]*')) then 2 else 0 end)
  +case when p.prefs->>'kind'='shift' or p.prefs#>>'{criteria,contract}'='shift' then 1 else 0 end
 from elixir_jobs_private.preferences84 p join auth.users u on u.id=p.person cross join times
 where p.person<>h and p.prefs->>'listed'='true' and u.deleted_at is null and u.email_confirmed_at is not null
 and (u.banned_until is null or u.banned_until<=now()) and coalesce(u.raw_user_meta_data->>'elixir_visibility','members')='members'
 and u.raw_user_meta_data->>'display_name' not like '%@%'
 and not exists(select from elixir_directory_internal.blocks757 where (owner_id=h and peer=p.person) or (owner_id=p.person and peer=h))
 and position(lower(z) in lower(p.prefs->>'areas'))>0 and not ((p.prefs->'off') ? st::date::text)
 and exists(select from jsonb_array_elements(p.prefs->'hours') w where w->>'day'=extract(dow from st)::int::text
   and w->>'start'<=to_char(st,'HH24:MI') and w->>'end'>=to_char(en,'HH24:MI'))
 and not exists(select from elixir_jobs_private.applications ap join elixir_jobs_private.slots s on s.job=ap.job
   where ap.person=p.person and ap.stage='accepted' and ap.confirmed_at is not null and ap.cancelled_at is null and s.starts<b and s.ends>a)
 and not exists(select from elixir_jobs_private.relief87 r where r.worker=p.person and r.state='accepted' and r.starts<b and r.ends>a)
$$;
revoke all on function elixir_jobs_private.available87(uuid,text,timestamptz,timestamptz) from public,anon,authenticated;

create function public.elixir_relief87(op text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=elixir_directory_internal.active83(); r elixir_jobs_private.relief87%rowtype;
 a timestamptz; b timestamptz; z text; loc text; who uuid; result jsonb;
begin
 if me is null then raise insufficient_privilege;end if;
 if payload is null or jsonb_typeof(payload)<>'object' or length(payload::text)>6000 then raise exception 'invalid';end if;
 if op in ('find','invite') then
  z:=trim(payload->>'area');loc:=trim(payload->>'location');
  if coalesce(length(z),0) not between 2 and 90 or coalesce(payload->>'start','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
   or coalesce(payload->>'end','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'invalid';end if;
  a:=((payload->>'date')::date+(payload->>'start')::time) at time zone 'Asia/Damascus';
  b:=((payload->>'date')::date+(payload->>'end')::time) at time zone 'Asia/Damascus';
  if a is null or not isfinite(a) or a<=now() or b<=a or a>now()+interval '180 days' then raise exception 'invalid time'; end if;
  if op='find' then
   return (select coalesce(jsonb_agg(x),'[]') from (select person id,display as name,priority from elixir_jobs_private.available87(me,z,a,b)
      order by priority desc,person limit 40) x);
  end if;
  who:=(payload->>'worker')::uuid;
  if coalesce(length(loc),0) not between 3 and 160 or coalesce(payload->>'currency','') not in ('SYP','USD')
     or coalesce(payload->>'pay','') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$' or (payload->>'pay')::numeric<=0 then raise exception 'invalid terms';end if;
  perform pg_advisory_xact_lock(687,hashtext(me::text));
  perform pg_advisory_xact_lock(601,hashtext(who::text));
  if exists(select from elixir_jobs_private.relief87 where host=me and starts<b and ends>a
    and (state in ('pending','accepted') or (worker=who and state='declined')))
    or not exists(select from elixir_jobs_private.available87(me,z,a,b) where person=who)
    then raise exception 'unavailable' using errcode='PT409';end if;
  if (select count(*) from elixir_jobs_private.relief87 where host=me and created>now()-interval '1 hour')>=20 then raise exception 'limit' using errcode='PT429';end if;
  insert into elixir_jobs_private.relief87(host,worker,starts,ends,area,location,pay,currency,urgent,unseen)
  values(me,who,a,b,z,loc,(payload->>'pay')::numeric,payload->>'currency',coalesce((payload->>'urgent')::boolean,false),who);
 elsif op in ('accept','decline','cancel') then
  if op='accept' then perform pg_advisory_xact_lock(601,hashtext(me::text));end if;
  if op='accept' then perform 1 from elixir_jobs_private.preferences84 where person=me for update;end if;
  select * into r from elixir_jobs_private.relief87 where id=(payload->>'id')::uuid and me in(host,worker) for update;
  if not found or r.starts<=clock_timestamp() or r.state not in ('pending','accepted') or
   (op='cancel' and r.state='pending' and me<>r.host) or
   (op<>'cancel' and (me<>r.worker or r.state<>'pending')) then raise exception 'invalid decision' using errcode='PT409';end if;
  if op='accept' then
   if not exists(select from elixir_jobs_private.available87(r.host,r.area,r.starts,r.ends) where person=me)
     or not exists(select from auth.users where id=r.host and deleted_at is null and email_confirmed_at is not null and (banned_until is null or banned_until<=now()))
     then raise exception 'conflict' using errcode='PT409';end if;
   update elixir_jobs_private.relief87 set state='declined',changed=now(),unseen=host
     where worker=me and id<>r.id and state='pending' and starts<r.ends and ends>r.starts;
  end if;
  update elixir_jobs_private.relief87 set state=case op when 'accept' then 'accepted' when 'decline' then 'declined' else 'cancelled' end,
    changed=now(),unseen=case when me=host then worker else host end where id=r.id;
 elsif op='seen' then
  update elixir_jobs_private.relief87 set unseen=null where unseen=me and (payload->'ids') ? (id::text||state);
 elsif op is distinct from 'list' then raise exception 'invalid operation';end if;
 select coalesce(jsonb_agg(x),'[]') into result from (
  select i.id,i.starts,i.ends,i.area,i.location,i.pay,i.currency,i.urgent,i.changed,i.host=me as outgoing,
    case when i.state='pending' and i.starts<=now() then 'expired' else i.state end as state,
    i.unseen=me and (i.state<>'pending' or i.starts>now()) as unread,i.starts>now() as future,
    u.id as peer,left(u.raw_user_meta_data->>'display_name',80) as name
  from elixir_jobs_private.relief87 i join auth.users u on u.id=case when i.host=me then i.worker else i.host end
  where me in(i.host,i.worker) and i.ends>now()-interval '90 days'
  order by (i.state='pending' and i.starts>now()) desc,i.urgent desc,i.changed desc) x;
 return result;
end $$;
revoke all on function public.elixir_relief87(text,jsonb) from public,anon;
grant execute on function public.elixir_relief87(text,jsonb) to authenticated;
notify pgrst,'reload schema';
