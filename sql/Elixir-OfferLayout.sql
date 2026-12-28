-- Only preserve the previous editorial text for rollback, never phones or member data.
create table elixir_editorial.offer_copy_history (
 item_id uuid primary key references elixir_editorial.items(id) on delete cascade,
 previous_text jsonb not null, saved_at timestamptz not null default now()
);
alter table elixir_editorial.offer_copy_history enable row level security;
revoke all on elixir_editorial.offer_copy_history from public, anon, authenticated;

-- Keep search, previews and matching aligned with the edited region.
create function elixir_editorial.sync_offer_area() returns trigger
language plpgsql set search_path = '' as $$
declare area_line text;
begin
 if new.entry->>'kind' in ('job','shift','investment') and
    new.entry->>'summary' like 'عن الفرصة: %' then
   area_line := substring(new.entry->>'summary' from E'\nالمنطقة: ([^\r\n]+)');
   if length(trim(area_line)) between 1 and 90 then
     new.entry:=new.entry||jsonb_build_object('area',trim(area_line));
   end if;
 end if;
 return new;
end $$;
revoke execute on function elixir_editorial.sync_offer_area() from public,anon,authenticated;
create trigger sync_offer_area before insert or update of entry on elixir_editorial.items
for each row execute function elixir_editorial.sync_offer_area();
