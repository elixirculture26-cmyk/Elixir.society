-- Use within an explicit rollback transaction after the schema has been installed.
select elixir_watch.tick();
select elixir_watch.tick();
do $$
declare r uuid:=gen_random_uuid(); denied boolean:=false;
begin
 if (select count(distinct kind) from elixir_watch.reports)<>3 then raise exception 'missing report';end if;
 if has_function_privilege('anon','public.elixir_watch11(text,jsonb)','execute') then raise exception 'unexpected access';end if;
 begin perform public.elixir_watch11('read');exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'admin guard';end if;
 insert into elixir_editorial.items(id,entry,source_key,stage,expires,fingerprint) values(r,jsonb_build_object('title','وظيفة اختبار','summary','ادفع رسوم التوظيف مقابل العمل','kind','job','url','https://example.org/1'),r::text,'pending',current_date+1,r::text);
 if not exists(select from elixir_watch.alerts where ref=r and code='R04' and effect='hold') then raise exception 'hold missing';end if;
 begin
  update elixir_editorial.items set stage='published' where id=r;
  raise exception 'publish should have failed';
 exception when sqlstate 'PT409' then null;
 end;
 perform elixir_watch.flag('R04','external',r,'test','test');
 perform elixir_watch.flag('R04','external',r,'test','test');
 if (select count(*) from elixir_watch.alerts where ref=r and code='R04')<>2 then raise exception 'duplicate';end if;
end $$;
select count(*) reports,(select count(*) from elixir_watch.rules) rules from elixir_watch.reports;
