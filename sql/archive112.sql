create schema continuity112;
revoke all on schema continuity112 from public,anon,authenticated;

create table continuity112.copies(id uuid primary key, received timestamptz not null default now(),kind text not null,amount int not null,packet text not null);
create function public.elixir_store112(token text,batch uuid,kind text,amount int,packet text) returns jsonb language plpgsql security definer set search_path='' as $$
declare saved text;
begin
 if length(token) is distinct from 64 or not exists(select from vault.decrypted_secrets where name='continuity112_transport' and token=encode(extensions.hmac(batch::text||':'||kind||':'||amount::text||':'||encode(sha256(convert_to(packet,'UTF8')),'hex'),decrypted_secret,'sha256'),'hex')) then raise insufficient_privilege;end if;
 if kind not in ('weekly','daily') or amount<0 or length(packet)>12000000 then raise exception 'invalid';end if;
 if amount=0 and kind='daily' then saved:='';
 else
 insert into continuity112.copies(id,kind,amount,packet) values(batch,kind,amount,packet) returning copies.packet into saved;
 end if;
 return jsonb_build_object('batch',batch,'digest',encode(sha256(convert_to(saved,'UTF8')),'hex'));
end $$;
revoke execute on function public.elixir_store112(text,uuid,text,int,text) from public,authenticated;
grant execute on function public.elixir_store112(text,uuid,text,int,text) to anon;
