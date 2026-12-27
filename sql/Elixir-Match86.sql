-- Additive. Existing RPCs and all historical listings remain unchanged.
create table elixir_jobs_private.terms86(
 ref uuid primary key, terms jsonb not null, revision int not null default 1,
 changed timestamptz not null default now(), actor uuid not null
);
create table elixir_jobs_private.weights86(
 id boolean primary key default true check(id),
 weights jsonb not null, revision int not null default 1
);
insert into elixir_jobs_private.weights86(weights) values('{"time":30,"area":25,"sector":20,"experience":15,"pay":10}');
alter table elixir_jobs_private.terms86 enable row level security;
alter table elixir_jobs_private.weights86 enable row level security;
revoke all on elixir_jobs_private.terms86,elixir_jobs_private.weights86 from public,anon,authenticated;

create function public.elixir_match86(op text default 'load',payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=elixir_directory_internal.active83();
 t jsonb:=case when op='save' then payload->'criteria' else payload->'terms' end; res jsonb; k text; v integer; target uuid;
 keys86 text[]:=array['time','area','sector','experience','pay']; sum86 int:=0;
begin
 if me is null then raise insufficient_privilege; end if;
 if op in ('admin','weights','annotate') and not exists(select from public.elixir_admins where user_id=me) then raise insufficient_privilege; end if;
 if op in ('submit','annotate','save') then
  if jsonb_typeof(t) is distinct from 'object' or length(t::text)>600 or
    (t-array['pay','max','currency','unit','years','sector','contract'])<>'{}'::jsonb
    or exists(select from jsonb_each(t) where jsonb_typeof(value) not in ('string','number'))
    or coalesce(t->>'sector','') not in ('','pharmacy','industry','sales','warehouse','hospital','research','other')
    or coalesce(t->>'contract','') not in ('','full_time','part_time','temporary','internship','shift')
    or coalesce(t->>'currency','') not in ('SYP','USD')
    or coalesce(t->>'unit','') not in ('hour','shift','day','week','month')
    or coalesce(t->>'years','') !~ '^([0-9]|[1-7][0-9]|80)?$'
    or coalesce(t->>'pay','') !~ '^([0-9]{1,12}([.][0-9]{1,2})?)?$'
    or coalesce(t->>'max','') !~ '^([0-9]{1,12}([.][0-9]{1,2})?)?$'
    or (nullif(t->>'max','') is not null and (nullif(t->>'pay','') is null or (t->>'max')::numeric<nullif(t->>'pay','')::numeric))
    then raise exception 'invalid terms' using errcode='PT422'; end if;
 end if;
 if op='submit' then
  if jsonb_typeof(payload->'post') is distinct from 'object' then raise exception 'missing post';end if;
  res:=public.elixir_jobs_v6('publish',payload->'post');
  insert into elixir_jobs_private.terms86(ref,terms,actor)
   select (x->>'id')::uuid,t,me from jsonb_array_elements(res) as q(x)
   join public.elixir_posts j on j.id=(x->>'id')::uuid and j.owner_id=me;
  get diagnostics v=row_count;
  if v=0 or v<>jsonb_array_length(res) then raise exception 'missing jobs';end if;
  return res;
 elsif op='annotate' then
  target:=(payload->>'ref')::uuid;
  if not exists(select from elixir_editorial.items where id=target and stage in ('pending','published') and entry->>'kind' in ('job','shift')) then raise exception 'invalid offer';end if;
  if (payload->>'revision')::int=0 then
    insert into elixir_jobs_private.terms86(ref,terms,actor) values(target,t,me) on conflict do nothing returning revision into v;
  else
    update elixir_jobs_private.terms86 set terms=t,revision=revision+1,changed=now(),actor=me where ref=target and revision=(payload->>'revision')::int returning revision into v;
  end if;
  if v is null then raise exception 'outdated' using errcode='PT409';end if;
  return to_jsonb(v);
 elsif op='weights' then
  foreach k in array keys86 loop
    if coalesce(payload->'weights'->>k,'') !~ '^[1-9][0-9]?$' then raise exception 'invalid weight';end if;
    sum86:=sum86+(payload->'weights'->>k)::int;
  end loop;
  if sum86<>100 or ((payload->'weights')-keys86)<>'{}'::jsonb then raise exception 'invalid sum';end if;
  update elixir_jobs_private.weights86 set weights=payload->'weights',revision=revision+1 where revision=(payload->>'revision')::int returning revision into v;
  if not found then raise exception 'outdated' using errcode='PT409';end if;
  return to_jsonb(v);
 elsif op='admin' then
  return jsonb_build_object('settings',(select to_jsonb(w) from elixir_jobs_private.weights86 w),
   'entries',(select coalesce(jsonb_object_agg(ref,jsonb_build_object('terms',terms,'revision',revision)),'{}') from elixir_jobs_private.terms86));
 elsif op in ('load','save','read') then
  res:=public.elixir_match84(op,payload);
  return res||jsonb_build_object('weights',(select weights from elixir_jobs_private.weights86),
   'offers',(select coalesce(jsonb_agg(x||jsonb_build_object('terms',coalesce(a.terms,'{}'),'contract',j.route_code) order by ord),'[]')
     from jsonb_array_elements(res->'offers') with ordinality as q(x,ord)
     left join elixir_jobs_private.terms86 a on a.ref=(x->>'id')::uuid
     left join public.elixir_posts j on j.id=(x->>'id')::uuid and (x->>'internal')::boolean));
 end if;
 raise exception 'unknown operation';
end $$;
revoke all on function public.elixir_match86(text,jsonb) from public,anon;
grant execute on function public.elixir_match86(text,jsonb) to authenticated;
notify pgrst,'reload schema';
