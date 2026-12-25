-- Elixir | تصدير تعريفات قاعدة البيانات للمراجعة الأمنية.
-- قراءة فقط: لا يغيّر شيئاً ولا يعرض بيانات الأعضاء.
-- شغّله في Supabase > SQL Editor ثم نزّل النتيجة عبر Export > CSV.
with scope as (
 select n.oid, n.nspname from pg_namespace n where n.nspname='public' or n.nspname like 'elixir%'
), parts as (
 select 1 as k, 'FUNCTION' as kind, s.nspname||'.'||p.proname as name,
  pg_get_functiondef(p.oid)||E';\n-- owner: '||pg_get_userbyid(p.proowner)||' | grants: '||coalesce(p.proacl::text,'DEFAULT (PUBLIC can execute)') as definition
 from pg_proc p join scope s on s.oid=p.pronamespace
 where p.prokind in ('f','p') and (s.nspname<>'public' or p.proname like 'elixir%')
  and not exists(select 1 from pg_depend d where d.objid=p.oid and d.classid='pg_proc'::regclass and d.deptype='e')
 union all
 select 2,'TABLE',s.nspname||'.'||c.relname,
  'rls: '||c.relrowsecurity||' | grants: '||coalesce(c.relacl::text,'owner only')||E'\n'||
  (select string_agg(a.attname||' '||format_type(a.atttypid,a.atttypmod)||coalesce(' grants '||a.attacl::text,''),E'\n' order by a.attnum)
   from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped)
 from pg_class c join scope s on s.oid=c.relnamespace
 where c.relkind in ('r','p','v','m') and (s.nspname<>'public' or c.relname like 'elixir%')
 union all
 select 3,'POLICY',schemaname||'.'||tablename||' / '||policyname,
  concat_ws(' | ',permissive,cmd,roles::text,'using: '||qual,'check: '||with_check)
 from pg_policies where schemaname='public' or schemaname like 'elixir%'
 union all
 select 4,'TRIGGER',t.tgrelid::regclass::text||' / '||t.tgname,pg_get_triggerdef(t.oid)
 from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
 where not t.tgisinternal and (n.nspname='public' or n.nspname like 'elixir%' or (n.nspname='auth' and c.relname='users'))
)
select kind,name,regexp_replace(definition,'(sb_secret_|eyJ)[A-Za-z0-9_.-]{12,}','***HIDDEN***','g') as definition
from parts order by k,name;
