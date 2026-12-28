-- Preserve public RPC signatures and grants. Only the private routines run with owner privileges.
set local lock_timeout='3s';
create schema elixir_internal101;
revoke all on schema elixir_internal101 from public,anon,authenticated,service_role;
grant usage on schema elixir_internal101 to anon,authenticated;
alter function public.elixir_community94(text, jsonb) set schema elixir_internal101;
create function public.elixir_community94(op text, args jsonb DEFAULT '{}'::jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $body$
 select elixir_internal101.elixir_community94($1,$2)
$body$;
revoke all on function public.elixir_community94(text, jsonb) from public,anon,authenticated,service_role;
grant execute on function public.elixir_community94(text, jsonb) to authenticated;
alter function public.elixir_desk85(text, jsonb) set schema elixir_internal101;
create function public.elixir_desk85(op text DEFAULT 'read'::text, data jsonb DEFAULT '{}'::jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $body$
 select elixir_internal101.elixir_desk85($1,$2)
$body$;
revoke all on function public.elixir_desk85(text, jsonb) from public,anon,authenticated,service_role;
grant execute on function public.elixir_desk85(text, jsonb) to authenticated;
alter function public.elixir_match84(text, jsonb) set schema elixir_internal101;
create function public.elixir_match84(op text DEFAULT 'load'::text, payload jsonb DEFAULT '{}'::jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $body$
 select elixir_internal101.elixir_match84($1,$2)
$body$;
revoke all on function public.elixir_match84(text, jsonb) from public,anon,authenticated,service_role;
grant execute on function public.elixir_match84(text, jsonb) to authenticated;
alter function public.elixir_match86(text, jsonb) set schema elixir_internal101;
create function public.elixir_match86(op text DEFAULT 'load'::text, payload jsonb DEFAULT '{}'::jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $body$
 select elixir_internal101.elixir_match86($1,$2)
$body$;
revoke all on function public.elixir_match86(text, jsonb) from public,anon,authenticated,service_role;
grant execute on function public.elixir_match86(text, jsonb) to authenticated;
alter function public.elixir_notices75() set schema elixir_internal101;
create function public.elixir_notices75() returns jsonb
language sql stable security invoker set search_path='' as $body$
 select elixir_internal101.elixir_notices75()
$body$;
revoke all on function public.elixir_notices75() from public,anon,authenticated,service_role;
grant execute on function public.elixir_notices75() to authenticated;
alter function public.elixir_permissions97(uuid, integer, text[], text) set schema elixir_internal101;
create function public.elixir_permissions97(target uuid, expected integer DEFAULT NULL::integer, disabled text[] DEFAULT NULL::text[], note text DEFAULT NULL::text) returns jsonb
language sql volatile security invoker set search_path='' as $body$
 select elixir_internal101.elixir_permissions97($1,$2,$3,$4)
$body$;
revoke all on function public.elixir_permissions97(uuid, integer, text[], text) from public,anon,authenticated,service_role;
grant execute on function public.elixir_permissions97(uuid, integer, text[], text) to authenticated;
alter function public.elixir_preview84() set schema elixir_internal101;
create function public.elixir_preview84() returns jsonb
language sql stable security invoker set search_path='' as $body$
 select elixir_internal101.elixir_preview84()
$body$;
revoke all on function public.elixir_preview84() from public,anon,authenticated,service_role;
grant execute on function public.elixir_preview84() to anon,authenticated;
alter function public.elixir_push96(text, jsonb) set schema elixir_internal101;
create function public.elixir_push96(op text, args jsonb DEFAULT '{}'::jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $body$
 select elixir_internal101.elixir_push96($1,$2)
$body$;
revoke all on function public.elixir_push96(text, jsonb) from public,anon,authenticated,service_role;
grant execute on function public.elixir_push96(text, jsonb) to authenticated;
alter function public.elixir_relief87(text, jsonb) set schema elixir_internal101;
create function public.elixir_relief87(op text, payload jsonb DEFAULT '{}'::jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $body$
 select elixir_internal101.elixir_relief87($1,$2)
$body$;
revoke all on function public.elixir_relief87(text, jsonb) from public,anon,authenticated,service_role;
grant execute on function public.elixir_relief87(text, jsonb) to authenticated;
alter function public.elixir_rights10(text, jsonb) set schema elixir_internal101;
create function public.elixir_rights10(op text, args jsonb DEFAULT '{}'::jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $body$
 select elixir_internal101.elixir_rights10($1,$2)
$body$;
revoke all on function public.elixir_rights10(text, jsonb) from public,anon,authenticated,service_role;
grant execute on function public.elixir_rights10(text, jsonb) to authenticated;
alter function public.elixir_stop96() set schema elixir_internal101;
create function public.elixir_stop96() returns void
language sql volatile security invoker set search_path='' as $body$
 select elixir_internal101.elixir_stop96()
$body$;
revoke all on function public.elixir_stop96() from public,anon,authenticated,service_role;
grant execute on function public.elixir_stop96() to authenticated;
notify pgrst,'reload schema';
set local lock_timeout='3s';
create index blocks757_peer_101 on elixir_directory_internal.blocks757(peer);
create index cases759_reviewer_101 on elixir_directory_internal.cases759(reviewer);
create index cases759_target_101 on elixir_directory_internal.cases759(target);
create index actions_person_101 on elixir_editorial.actions(person);
create index cases75_item_101 on elixir_editorial.cases75(item);
create index cases75_post_101 on elixir_editorial.cases75(post);
create index bookmarks_job_101 on elixir_jobs_private.bookmarks(job);
create index links94_recipient_101 on elixir_jobs_private.links94(recipient);
create index views94_viewer_101 on elixir_jobs_private.views94(viewer);
-- Identical B-tree indexes remain under the original names.
drop index elixir_directory_internal.elixir_dm_recipient83,elixir_directory_internal.elixir_dm_sender83,elixir_directory_internal.elixir_support_owner83;
