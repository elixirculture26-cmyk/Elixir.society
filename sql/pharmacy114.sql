-- Internal shifts never create posts or public profiles.
create schema pharmacy114;
revoke all on schema pharmacy114 from public,anon,authenticated;
create table pharmacy114.staff(
 id uuid primary key default gen_random_uuid(),
 branch uuid not null references elixir_jobs_private.branches12(id) on delete cascade,
 label text not null check(length(label) between 2 and 80),
 phone text not null default '' check(length(phone)<=30),
 specialty text not null default '' check(length(specialty)<=80),
 member uuid references auth.users on delete set null,
 candidate uuid references auth.users on delete set null,
 invitation bytea unique, deadline timestamptz,
 active boolean not null default true, unique(branch,member),unique(branch,id));
create index staff_member114 on pharmacy114.staff(member);
create table pharmacy114.settings(
 branch uuid primary key references elixir_jobs_private.branches12(id) on delete cascade,
 hours text not null check(length(hours)<=140));
create table pharmacy114.duties(
 id uuid primary key default gen_random_uuid(),branch uuid not null,worker uuid not null,
 starts timestamptz not null,ends timestamptz not null,
 pay bigint not null check(pay between 0 and 99999999999),
 status text not null default 'planned' check(status in ('planned','absent','present','cancelled')),
 arrived timestamptz,left_at timestamptz, substitute uuid, previous uuid,
 check(ends>starts and ends<=starts+interval '24 hours'),
 check(left_at is null or (arrived is not null and left_at>arrived and left_at<=arrived+interval '36 hours')),
 foreign key(branch,worker) references pharmacy114.staff(branch,id) on delete cascade,
 foreign key(branch,substitute) references pharmacy114.staff(branch,id),
 foreign key(branch,previous) references pharmacy114.staff(branch,id));
create index duties114_time on pharmacy114.duties(branch,starts);
create index duties114_worker on pharmacy114.duties(worker,starts);
alter table pharmacy114.staff enable row level security;
alter table pharmacy114.duties enable row level security;
alter table pharmacy114.settings enable row level security;
revoke all on all tables in schema pharmacy114 from public,anon,authenticated;

create function pharmacy114.run(op text,a jsonb) returns jsonb
language plpgsql security definer set search_path='' set timezone='Asia/Damascus' as $$
declare
 me uuid:=elixir_directory_internal.active83(); b uuid:=(a->>'branch')::uuid;
 sid uuid:=(a->>'staff')::uuid; did uuid:=(a->>'duty')::uuid;
 d pharmacy114.duties; s pharmacy114.staff; code text; n int; t timestamptz; u timestamptz;
 start_day date:=coalesce((a->>'date')::date,current_date); span int:=coalesce((a->>'days')::int,7);
begin
 if me is null or op is null or jsonb_typeof(a) is distinct from 'object' or length(a::text)>2500
 or span not between 1 and 31 or not isfinite(start_day) then raise insufficient_privilege;end if;
 if op not in ('load','mine','unlink') and elixir_directory_internal.limited10(me) then raise insufficient_privilege;end if;
 if op='unlink' then
  update pharmacy114.staff set member=null,candidate=null,invitation=null,deadline=null
   where id=sid and (member=me or candidate=me);
  return '{}'::jsonb;
 end if;
 if elixir_jobs_private.student12(me) then raise insufficient_privilege;end if;
 if op='claim' then
  update pharmacy114.staff set candidate=me,invitation=null
   where invitation=sha256(convert_to(trim(a->>'code'),'UTF8')) and active and deadline>now()
   and member is null and candidate is null and not exists(select from elixir_jobs_private.branches12 br where br.id=staff.branch and br.owner=me);
  if not found then raise sqlstate 'PT410';end if;
  return '{}'::jsonb;
 end if;
 if op='mine' then
  return jsonb_build_object('teams',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'title',br.title,'linked',x.member=me,
   'duties',coalesce((select jsonb_agg(jsonb_build_object('id',y.id,'starts',y.starts,'ends',y.ends,'offer',y.substitute=x.id,
    'status',y.status,'pay',y.pay,'arrived',y.arrived,'left_at',y.left_at) order by y.starts)
    from pharmacy114.duties y where x.member=me and (y.worker=x.id or y.substitute=x.id) and y.status<>'cancelled'
    and y.starts>=start_day and y.starts<start_day+span),'[]')))
   from pharmacy114.staff x join elixir_jobs_private.branches12 br on br.id=x.branch
   where (x.member=me or (x.candidate=me and x.deadline>now())) and x.active),'[]'));
 end if;
 if op in ('accept','decline') then
  select branch into b from pharmacy114.staff where id=sid and member=me and active;
 end if;
 perform 1 from elixir_jobs_private.branches12 br where br.id=b and
 (op in ('accept','decline') or (br.owner=me and exists(select from elixir_jobs_private.paths12 where person=me and not student and prefs->'paths' ? 'owner'))) for update;
 if not found then raise insufficient_privilege;end if;
 if sid is not null then
  select * into s from pharmacy114.staff where branch=b and id=sid for update;
  if not found then raise insufficient_privilege;end if;
 end if;
 if did is not null then
  select * into d from pharmacy114.duties where branch=b and id=did for update;
  if not found then raise insufficient_privilege;end if;
 end if;
 if op='load' then
  return jsonb_build_object('hours',(select hours from pharmacy114.settings where branch=b),
   'staff',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'label',x.label,'phone',x.phone,'specialty',x.specialty,'active',x.active,
    'linked',x.member is not null,'invited',x.invitation is not null and x.deadline>now(),
    'candidate',case when x.deadline>now() then x.candidate end,
    'who',case when x.deadline>now() then u1.raw_user_meta_data->>'display_name' end) order by x.active desc,x.label)
    from pharmacy114.staff x left join auth.users u1 on u1.id=x.candidate where x.branch=b),'[]'),
   'duties',coalesce((select jsonb_agg(to_jsonb(y) order by y.starts) from pharmacy114.duties y
    where y.branch=b and y.starts>=start_day and y.starts<start_day+span),'[]'));
 elsif op='settings' then
  update elixir_jobs_private.branches12 set title=trim(a->>'title'),place=trim(a->>'place') where id=b;
  insert into pharmacy114.settings values(b,trim(a->>'hours')) on conflict(branch) do update set hours=excluded.hours;
 elsif op='staff' then
  if sid is null then
   if (select count(*) from pharmacy114.staff where branch=b)>=250 then raise sqlstate 'PT429';end if;
   insert into pharmacy114.staff(branch,label,phone,specialty) values(b,trim(a->>'label'),trim(a->>'phone'),trim(a->>'specialty'));
  else
   update pharmacy114.staff set label=trim(a->>'label'),phone=trim(a->>'phone'),specialty=trim(a->>'specialty') where id=sid;
  end if;
 elsif op='toggle' and sid is not null then
  if s.active and exists(select from pharmacy114.duties where (worker=sid or substitute=sid) and ends>now() and status<>'cancelled') then raise sqlstate 'PT409';end if;
  update pharmacy114.staff set active=not active,member=null,candidate=null,invitation=null,deadline=null where id=sid;
 elsif op='invite' and s.active and s.member is null then
  code:=encode(extensions.gen_random_bytes(16),'hex');
  update pharmacy114.staff set invitation=sha256(convert_to(code,'UTF8')),candidate=null,deadline=now()+interval '72 hours' where id=sid;
  return jsonb_build_object('code',code);
 elsif op='approve' and s.active and s.member is null and s.deadline>now() and s.candidate=(a->>'candidate')::uuid then
  update pharmacy114.staff set member=candidate,candidate=null,deadline=null,invitation=null where id=sid;
 elsif op='revoke' then
  update pharmacy114.staff set candidate=null,member=null,deadline=null,invitation=null where id=sid;
 elsif op='cancel' and d.status='planned' then
  update pharmacy114.duties set status='cancelled',substitute=null where id=did;
 elsif op='attendance' and d.starts<=now() and d.status<>'cancelled' then
  t:=(a->>'arrived')::timestamptz;u:=(a->>'left_at')::timestamptz;
  if a->>'status'='absent' then t:=null;u:=null;
  elsif a->>'status' is distinct from 'present' or t is null or t>now() or u>now() or t<d.starts-interval '6 hours' or t>d.ends then raise sqlstate 'PT422';end if;
  update pharmacy114.duties set status=a->>'status',arrived=t,left_at=u,substitute=null where id=did;
 elsif op='withdraw' and d.status='planned' then
  update pharmacy114.duties set substitute=null where id=did;
 elsif op in ('plan','replace','accept','decline') then
  if s.active is not true or (did is not null and d.status<>'planned') then raise insufficient_privilege;end if;
  if op<>'plan' and (did is null or d.worker=sid or d.ends<=now()) then raise insufficient_privilege;end if;
  if op in ('accept','decline') and (s.member is distinct from me or d.substitute is distinct from sid) then raise insufficient_privilege;end if;
  if op='decline' then update pharmacy114.duties set substitute=null where id=did;return '{}'::jsonb;end if;
  if op='plan' then
   n:=case when did is null then (a->>'weeks')::int else 1 end;
   t:=(a->>'starts')::timestamptz;u:=(a->>'ends')::timestamptz;
   if n is null or n not between 1 and 12 or not isfinite(t) or not isfinite(u) or u<=t or u>t+interval '24 hours' then raise sqlstate 'PT422';end if;
  else t:=d.starts;u:=d.ends;n:=1;end if;
  if s.member is not null then perform pg_advisory_xact_lock(114,hashtext(s.member::text)); end if;
  for i in 1..n loop
   if exists(select from pharmacy114.duties y join pharmacy114.staff x on x.id=y.worker
    where (y.worker=sid or x.member=s.member) and y.id is distinct from did and y.status not in ('cancelled','absent') and y.starts<u and y.ends>t)
    or exists(select from elixir_jobs_private.slots z join elixir_jobs_private.applications ap on ap.job=z.job
     where ap.person=s.member and ap.confirmed_at is not null and ap.cancelled_at is null and ap.stage='accepted' and z.starts<u and z.ends>t)
   then raise sqlstate 'PT409';end if;
   if op='replace' and s.member is not null then
    update pharmacy114.duties set substitute=sid where id=did;
   elsif op in ('replace','accept') then
    update pharmacy114.duties set previous=worker,worker=sid,substitute=null where id=did;
   elsif did is null then
    insert into pharmacy114.duties(branch,worker,starts,ends,pay) values(b,sid,t,u,(a->>'pay')::bigint);
   else
    update pharmacy114.duties set worker=sid,starts=t,ends=u,pay=(a->>'pay')::bigint,substitute=null where id=did;
   end if;
   t:=t+interval '7 days';u:=u+interval '7 days';
  end loop;
 else raise insufficient_privilege;end if;
 return '{}'::jsonb;
end $$;
revoke all on function pharmacy114.run(text,jsonb) from public,anon,authenticated;
create function public.elixir_pharmacy114(op text,args jsonb) returns jsonb language sql security definer set search_path='' as $$
 select pharmacy114.run(op,args)
$$;
revoke all on function public.elixir_pharmacy114(text,jsonb) from public,anon;
grant execute on function public.elixir_pharmacy114(text,jsonb) to authenticated;
