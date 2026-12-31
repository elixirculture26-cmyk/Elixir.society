-- Private workspace. No grants on tables, no privileged keys in browser code.
create table elixir_jobs_private.paths12(
 person uuid primary key references auth.users(id) on delete cascade,
 student boolean not null, prefs jsonb not null default '{}');
create table elixir_jobs_private.branches12(
 id uuid primary key default gen_random_uuid(), owner uuid not null references auth.users(id) on delete cascade,
 title text not null check(length(trim(title)) between 2 and 80), place text not null check(length(trim(place)) between 2 and 160),
 unique(owner,title,place));
create table elixir_jobs_private.roster12(
 job uuid primary key references public.elixir_posts(id) on delete cascade,
 branch uuid not null references elixir_jobs_private.branches12(id) on delete cascade,
 attendance text check(attendance in ('present','absent')), recorded timestamptz);
create index roster12_branch on elixir_jobs_private.roster12(branch);
revoke all on elixir_jobs_private.paths12,elixir_jobs_private.branches12,elixir_jobs_private.roster12 from public,anon,authenticated;
alter table elixir_jobs_private.paths12 enable row level security;
alter table elixir_jobs_private.branches12 enable row level security;
alter table elixir_jobs_private.roster12 enable row level security;

-- Only declared preferences. Never grant verification or administrator privileges.
create function elixir_jobs_private.seed111() returns trigger language plpgsql security definer set search_path='' as $$
declare picks jsonb:=new.raw_user_meta_data->'elixir_paths111';
begin
 if jsonb_typeof(picks)='array' then
  if picks='["student"]'::jsonb or
    (jsonb_array_length(picks) between 1 and 4 and picks <@ '["owner","shift","career","graduate"]'::jsonb
     and jsonb_array_length(picks)=(select count(distinct value) from jsonb_array_elements_text(picks))) then
   insert into elixir_jobs_private.paths12(person,student,prefs)
    values(new.id,picks='["student"]'::jsonb,jsonb_build_object('paths',picks)) on conflict(person) do nothing;
  end if;
 end if;
 return new;
end $$;
revoke all on function elixir_jobs_private.seed111() from public,anon,authenticated;
create trigger elixir_paths111 after insert on auth.users for each row execute function elixir_jobs_private.seed111();

create function elixir_jobs_private.student12(p uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select student from elixir_jobs_private.paths12 where person=p),false)
 or exists(select from auth.users where id=p and (raw_user_meta_data->>'elixir_profession' like '%طالب%' or raw_user_meta_data->'elixir_paths111' ? 'student'))
$$;
revoke all on function elixir_jobs_private.student12(uuid) from public,anon,authenticated;
create function elixir_jobs_private.guard12() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='applications' then
  if exists(select from public.elixir_posts j where j.id=new.job and
    ((j.route_code='shift' and elixir_jobs_private.student12(new.person))))
  then raise insufficient_privilege;end if;
 elsif tg_table_name='relief87' then
  if elixir_jobs_private.student12(new.worker) or elixir_jobs_private.student12(new.host) then raise insufficient_privilege;end if;
 elsif new.route_code='shift' and elixir_jobs_private.student12(new.owner_id) then raise insufficient_privilege;
 end if;
 return new;
end $$;
revoke all on function elixir_jobs_private.guard12() from public,anon,authenticated;
create trigger student12 before insert on elixir_jobs_private.applications for each row execute function elixir_jobs_private.guard12();
create trigger student12 before insert on elixir_jobs_private.relief87 for each row execute function elixir_jobs_private.guard12();
create trigger student12 before insert on public.elixir_posts for each row execute function elixir_jobs_private.guard12();

create function elixir_internal101.paths12(op text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=elixir_directory_internal.active83(); st boolean; selected_branch elixir_jobs_private.branches12%rowtype;
 ids uuid[]; result jsonb; times jsonb; bid uuid; start_at timestamp; end_at timestamp; n int;
begin
 if me is null or jsonb_typeof(args) is distinct from 'object' or length(args::text)>4000 or op is null then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(970,hashtext(me::text));
 st:=elixir_jobs_private.student12(me);
 if op<>'load' and elixir_directory_internal.limited10(me) then raise insufficient_privilege;end if;
 if op in ('branch','publish','attendance') and not exists(
    select from elixir_jobs_private.paths12 where person=me and not student and prefs->'paths' ? 'owner'
 ) then raise insufficient_privilege;end if;
 if op='prefs' then
  if args->'paths'='["student"]'::jsonb and not exists(select from elixir_jobs_private.paths12 where person=me) then st:=true;end if;
  if jsonb_typeof(args->'paths') is distinct from 'array' then raise insufficient_privilege;end if;
  if jsonb_array_length(args->'paths')<>(select count(distinct value) from jsonb_array_elements_text(args->'paths')) or
    (args-array['paths','specialty','year','university'])<>'{}'::jsonb then raise insufficient_privilege;end if;
  if length(args::text)>1400 or jsonb_typeof(args->'paths') is distinct from 'array' or jsonb_array_length(args->'paths') not between 1 and 4 or
   not (args->'paths' <@ case when st then '["student"]'::jsonb else '["shift","career","graduate","owner"]'::jsonb end)
  then raise insufficient_privilege;end if;
  insert into elixir_jobs_private.paths12 values(me,st,args) on conflict(person) do update set prefs=excluded.prefs,student=excluded.student;
 elsif op='branch' and not st then
  if (select count(*) from elixir_jobs_private.branches12 where owner=me)>=20 then raise sqlstate 'PT429';end if;
  insert into elixir_jobs_private.branches12(owner,title,place) values(me,trim(args->>'title'),trim(args->>'place'));
 elsif op='publish' and not st then
  select array_agg(distinct value::uuid) into ids from jsonb_array_elements_text(args->'branches');
  if coalesce(cardinality(ids),0) not between 1 and 10 or
   (select count(*) from elixir_jobs_private.branches12 where owner=me and id=any(ids))<>cardinality(ids)
  then raise insufficient_privilege;end if;
  start_at:=(args->>'start')::timestamp;end_at:=(args->>'end')::timestamp;n:=(args->>'weeks')::int;
  if n is null or n not between 1 and 4 or n*cardinality(ids)>12 or start_at is null or end_at is null or end_at<=start_at or end_at-start_at>interval '24 hours'
   or coalesce(length(trim(args->>'body')),0) not between 8 and 1500 or coalesce(args->>'pay','') !~ '^[1-9][0-9]{0,10}$'
  then raise sqlstate 'PT422';end if;
  select jsonb_agg(jsonb_build_object('start',start_at+i*interval '7 days','end',end_at+i*interval '7 days')) into times from generate_series(0,n-1) i;
  foreach bid in array ids loop
   select * into strict selected_branch from elixir_jobs_private.branches12 where owner=me and id=bid;
   if exists(select from elixir_jobs_private.roster12 r join elixir_jobs_private.slots s using(job) join public.elixir_posts j on j.id=r.job
    cross join jsonb_array_elements(times) t where r.branch=bid and j.status<>'rejected' and s.starts<((t->>'end')::timestamp at time zone 'Asia/Damascus') and s.ends>((t->>'start')::timestamp at time zone 'Asia/Damascus'))
   then raise sqlstate 'PT409';end if;
   result:=elixir_internal101.elixir_match86('submit',jsonb_build_object('terms',jsonb_build_object('sector','pharmacy','contract','shift','pay',args->>'pay','currency','SYP','unit','shift'),
    'post',jsonb_build_object('slots',times,'phone',args->>'phone','route_code','shift','body',concat_ws(chr(10),'مطلوب صيدلي مناوب',selected_branch.title,selected_branch.place,args->>'body','أجر المناوبة بالليرة السورية · '||(args->>'pay')))));
   insert into elixir_jobs_private.roster12(job,branch) select (x->>'id')::uuid,bid from jsonb_array_elements(result) x;
  end loop;
 elsif op='attendance' and not st then
  update elixir_jobs_private.roster12 r set attendance=args->>'state',recorded=now()
   from elixir_jobs_private.branches12 b,elixir_jobs_private.slots s,elixir_jobs_private.applications a
   where b.id=r.branch and b.owner=me and r.job=(args->>'job')::uuid and s.job=r.job and s.starts<=now()
    and a.job=r.job and a.stage='accepted' and a.confirmed_at is not null and args->>'state' in ('present','absent');
  if not found then raise insufficient_privilege;end if;
 elsif op<>'load' then raise insufficient_privilege;
 end if;
 return jsonb_build_object('student',st,'prefs',(select prefs from elixir_jobs_private.paths12 where person=me),
 'branches',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'place',place) order by title) from elixir_jobs_private.branches12 where owner=me and not st),'[]'),
 'jobs',coalesce((select jsonb_agg(to_jsonb(t)) from (
 select r.job,r.branch,r.attendance,j.status,s.starts,s.ends,(select count(*) from elixir_jobs_private.applications a where a.job=j.id and a.stage in ('pending','accepted')) applicants,
 (select a.applicant from elixir_jobs_private.applications a where a.job=j.id and a.stage='accepted' and a.confirmed_at is not null limit 1) assigned
 from elixir_jobs_private.roster12 r join elixir_jobs_private.branches12 b on b.id=r.branch join public.elixir_posts j on j.id=r.job join elixir_jobs_private.slots s on s.job=r.job
 where not st and b.owner=me and j.owner_id=me order by s.starts desc limit 200)t),'[]'));
end $$;
create function public.elixir_paths12(op text,args jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$
 select elixir_internal101.paths12(op,args)
$$;
revoke all on function elixir_internal101.paths12(text,jsonb),public.elixir_paths12(text,jsonb) from public,anon;
grant execute on function elixir_internal101.paths12(text,jsonb),public.elixir_paths12(text,jsonb) to authenticated;
