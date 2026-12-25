-- Elixir 7.9 | نفّذه بعد رفع الواجهة 7.9، وقبل تفعيل CAPTCHA protection في Supabase.
-- يزيل اختبار الأرقام القديم. يتولى Supabase التحقق من Cloudflare Turnstile بدلاً منه.
-- يبقى تسجيل الموافقة على السياسة كما كان. يمكن تكرار تنفيذه.
begin;
do $$ begin
 if to_regclass('elixir_directory_internal.accept760') is null then raise exception 'Wrong project'; end if;
end $$;
create or replace function elixir_directory_internal.enforce760() returns trigger
language plpgsql security definer set search_path='' as $function$
begin
 if new.raw_app_meta_data->>'provider'='email' and new.invited_at is null then
  if new.raw_user_meta_data->>'policy760' is distinct from '7.6' then raise exception 'policy acceptance required'; end if;
  insert into elixir_directory_internal.accept760(user_id,policy) values(new.id,'7.6');
 end if;
 return new;
end $function$;
revoke all on function elixir_directory_internal.enforce760() from public,anon,authenticated;
drop function if exists public.elixir_gate760(text,jsonb);
drop table if exists elixir_directory_internal.gate760; -- رموز مؤقتة عمرها خمس دقائق فقط
notify pgrst,'reload schema';
commit;
select to_regprocedure('public.elixir_gate760(text,jsonb)') is null as old_gate_removed_must_be_true,
 exists(select 1 from pg_trigger where tgname='elixir_signup760') as policy_trigger_must_be_true;
