-- Append-only history. Absence of a record preserves normal membership.
create table elixir_directory_internal.permissions97 (
 person uuid references auth.users(id) on delete cascade,
 rev integer not null, blocked text[] not null,
 actor uuid not null, reason text not null, changed timestamptz not null default now(),
 primary key(person,rev)
);
alter table elixir_directory_internal.permissions97 enable row level security;
revoke all on elixir_directory_internal.permissions97 from public,anon,authenticated;

create function public.elixir_permissions97(target uuid, expected integer default null, disabled text[] default null, note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=elixir_directory_internal.active83();
 prev elixir_directory_internal.permissions97%rowtype;
begin
 if me is null or not exists(select from public.elixir_admins where user_id=me)
 or target=me or exists(select from public.elixir_admins where user_id=target)
 then raise insufficient_privilege; end if;
 if not exists(select from auth.users where id=target and deleted_at is null) then raise exception 'unknown member';end if;
 perform pg_advisory_xact_lock(970,hashtext(target::text));
 select * into prev from elixir_directory_internal.permissions97 where person=target order by rev desc limit 1;
 if disabled is not null then
  if expected is distinct from coalesce(prev.rev,0) then raise sqlstate 'PT409' using message='refresh';end if;
  if cardinality(disabled)>6 or not(disabled <@ array['posts','jobs','apply','relief','chat','links'])
    or cardinality(disabled)<>(select count(distinct k) from unnest(disabled) k)
    or coalesce(length(trim(note)),0) not between 3 and 300 then raise exception 'invalid changes';end if;
  insert into elixir_directory_internal.permissions97(person,rev,blocked,actor,reason)
  values(target,expected+1,disabled,me,trim(note)) returning * into prev;
 end if;
 return jsonb_build_object('rev',coalesce(prev.rev,0),'blocked',coalesce(prev.blocked,'{}'::text[]),'reason',prev.reason,'changed',prev.changed);
end $$;
revoke all on function public.elixir_permissions97(uuid,integer,text[],text) from public,anon,authenticated;
grant execute on function public.elixir_permissions97(uuid,integer,text[],text) to authenticated;

create function elixir_directory_internal.guard97() returns trigger
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); capability text:=tg_argv[0]; restrictions text[];
begin
 if me is null then return new; end if;
 select blocked into restrictions from elixir_directory_internal.permissions97 where person=me order by rev desc limit 1;
 if restrictions is null then return new;end if;
 if capability='posts' then
  if new.route_code in ('shift','full_time','part_time','internship') then capability:='jobs'; end if;
 end if;
 if capability=any(restrictions) and not exists(select from public.elixir_admins where user_id=me)
 then raise sqlstate 'EX097' using message='member action restricted'; end if;
 return new;
end $$;
revoke all on function elixir_directory_internal.guard97() from public,anon,authenticated;
create trigger permissions97 before insert on public.elixir_posts for each row execute function elixir_directory_internal.guard97('posts');
create trigger permissions97 before insert on elixir_jobs_private.applications for each row execute function elixir_directory_internal.guard97('apply');
create trigger permissions97 before insert on elixir_jobs_private.relief87 for each row execute function elixir_directory_internal.guard97('relief');
create trigger permissions97 before insert on elixir_directory_internal.dm757 for each row execute function elixir_directory_internal.guard97('chat');
create trigger permissions97 before insert on elixir_jobs_private.links94 for each row execute function elixir_directory_internal.guard97('links');
