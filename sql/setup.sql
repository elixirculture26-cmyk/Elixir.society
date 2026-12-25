-- Elixir demo. Run once in Supabase SQL Editor.
begin;
create table public.elixir_admins (
 user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.elixir_posts (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 author text not null check(char_length(trim(author)) between 1 and 80),
 body text not null check(char_length(trim(body)) between 8 and 3000),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 created_at timestamptz not null default now()
);
alter table public.elixir_admins enable row level security;
alter table public.elixir_posts enable row level security;
revoke all on public.elixir_admins,public.elixir_posts from public,anon,authenticated;
grant select on public.elixir_admins to authenticated;
grant select(id,author,body,status,created_at), insert(author,body), update(status) on public.elixir_posts to authenticated;
create policy self_check on public.elixir_admins for select to authenticated using (user_id = (select auth.uid()));
create policy visible_posts on public.elixir_posts for select to authenticated using (
 status='approved' or owner_id=(select auth.uid()) or exists(select 1 from public.elixir_admins where user_id=(select auth.uid()))
);
create policy submit_post on public.elixir_posts for insert to authenticated with check (
 owner_id=(select auth.uid()) and status='pending'
);
create policy moderate_posts on public.elixir_posts for update to authenticated using (
 exists(select 1 from public.elixir_admins where user_id=(select auth.uid()))
) with check (exists(select 1 from public.elixir_admins where user_id=(select auth.uid())));
commit;
-- Separate step after creating your admin account. Replace YOUR_ADMIN_UUID and remove the leading -- on the next line only.
-- insert into public.elixir_admins(user_id) values ('YOUR_ADMIN_UUID') on conflict do nothing;
