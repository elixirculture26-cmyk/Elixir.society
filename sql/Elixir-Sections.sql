-- Run once on the existing Elixir project (after the v3 directory setup).
begin;
alter table public.elixir_posts add column if not exists route_code text not null default 'general';
alter table public.elixir_posts drop constraint if exists elixir_posts_route_v4;
alter table public.elixir_posts add constraint elixir_posts_route_v4 check (route_code in ('general', 'science', 'discussion', 'experience', 'clinical', 'industrial', 'graduates', 'shift', 'full_time', 'part_time', 'internship', 'pharmacy', 'company', 'warehouse', 'hospital', 'university', 'study', 'review', 'summary', 'course', 'event', 'workshop', 'seminar', 'professional', 'institutional'));
grant select(route_code), insert(route_code) on public.elixir_posts to authenticated;
notify pgrst,'reload schema';
commit;
select route_code,count(*) as posts from public.elixir_posts group by route_code;
