create schema continuity112;
revoke all on schema continuity112 from public,anon,authenticated;
create table continuity112.runs(
 id uuid primary key default gen_random_uuid(), started timestamptz not null default now(),
 kind text not null, request bigint, digest text, versions jsonb, total int, result text default 'pending');
create index on continuity112.runs(started desc);
create table continuity112.receipts(item text primary key, version text not null,confirmed timestamptz not null,run uuid not null);
create function continuity112.guard() returns trigger language plpgsql security definer set search_path='' set timezone='UTC' as $$
begin
 if not exists(select from continuity112.receipts where item=old.id::text and version=encode(sha256(convert_to(to_jsonb(old)::text,'UTF8')),'hex'))
 then raise exception 'Missing confirmed archive version'; end if;
 return old;
end $$;
create function continuity112.send(k text) returns void language plpgsql set search_path='' set timezone='UTC' as $$
declare
 payload jsonb; versions jsonb; n int; packet text; token text; secret text; rid uuid:=gen_random_uuid(); req bigint; hash text;
begin
 if k is null or k not in ('daily','weekly') or not pg_try_advisory_xact_lock(112123) then return;end if;
 select decrypted_secret into strict token from vault.decrypted_secrets where name='continuity112_transport';
 select decrypted_secret into strict secret from vault.decrypted_secrets where name='continuity112_recovery';
 select coalesce(jsonb_agg(to_jsonb(i)),'[]'),jsonb_object_agg(i.id::text,encode(sha256(convert_to(to_jsonb(i)::text,'UTF8')),'hex')),count(*)
 into payload,versions,n from elixir_editorial.items i where k='weekly' or
 (stage='archived' and not exists(select from continuity112.receipts where item=i.id::text and version=encode(sha256(convert_to(to_jsonb(i)::text,'UTF8')),'hex')));
 if n=0 and k='daily' then packet:='';else
 packet:=encode(extensions.pgp_sym_encrypt(payload::text,secret,'cipher-algo=aes256,compress-algo=1'),'base64');
 if extensions.pgp_sym_decrypt(decode(packet,'base64'),secret)::jsonb is distinct from payload then raise exception 'backup check failed';end if;
 end if;
 hash:=encode(sha256(convert_to(packet,'UTF8')),'hex');
 req:=net.http_post(url:='https://lykorherglbjrrhrvilj.supabase.co/rest/v1/rpc/elixir_store112',
 headers:=jsonb_build_object('Content-Type','application/json','apikey','sb_publishable_0zva8JzXJIyJSV15WF9uvA_GaS5tOQp'),
 body:=jsonb_build_object('token',encode(extensions.hmac(rid::text||':'||k||':'||n::text||':'||hash,token,'sha256'),'hex'),'batch',rid,'kind',k,'packet',packet,'amount',n),timeout_milliseconds:=15000);
 insert into continuity112.runs(id,kind,request,digest,versions,total) values(rid,k,req,hash,versions,n);
end $$;
create function continuity112.collect() returns void language plpgsql set search_path='' set timezone='UTC' as $$
declare r record;ok boolean;
begin
 for r in select a.*,b.status_code,b.content from continuity112.runs a left join net._http_response b on b.id=a.request
 where a.result='pending' and (b.id is not null or a.started<now()-interval '10 minutes') for update of a loop
 ok:=false;
 if r.status_code=200 then
 begin ok:=(r.content::jsonb->>'batch'=r.id::text and r.content::jsonb->>'digest'=r.digest);exception when others then ok:=false;end;
 end if;
 update continuity112.runs set result=case when ok then 'ok' else 'failed' end where id=r.id;
 if ok then
 insert into continuity112.receipts select key,value,r.started,r.id from jsonb_each_text(r.versions)
 on conflict(item) do update set version=excluded.version,confirmed=excluded.confirmed,run=excluded.run
 where continuity112.receipts.confirmed<excluded.confirmed;
 end if;
 end loop;
end $$;
revoke execute on all functions in schema continuity112 from public,anon,authenticated;
select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'continuity112_transport');
select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'continuity112_recovery');
