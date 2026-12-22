-- Scion v2 · 22/12 : l'ancien site et /v2/ gardent le même réglage Visible / Masqué.
-- L'ancien site ne connaît que characters.visible ; /v2/ lit character_tables.
-- 1. Réaligne les liens existants. 2. Les garde alignés ensuite.
-- 3. Quand un joueur quitte la table ou en est retiré, ses personnages y sont masqués.
begin;

create or replace function public.scion_sync_origin_link() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.table_id is not null then
    insert into character_tables (character_id, table_id, visible)
    values (new.id, new.table_id, coalesce(new.visible, false))
    on conflict (character_id, table_id) do update set visible = excluded.visible;
  end if;
  return new;
end $$;

drop trigger if exists scion_sync_origin_link on public.characters;
create trigger scion_sync_origin_link
  after insert or update of visible, table_id on public.characters
  for each row execute function public.scion_sync_origin_link();

create or replace function public.scion_hide_on_leave() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update characters set visible = false where owner_id = old.user_id and table_id = old.table_id;
  update character_tables ct set visible = false from characters c
    where ct.table_id = old.table_id and c.id = ct.character_id and c.owner_id = old.user_id;
  return old;
end $$;

drop trigger if exists scion_hide_on_leave on public.table_members;
create trigger scion_hide_on_leave
  after delete on public.table_members
  for each row execute function public.scion_hide_on_leave();

revoke all on function public.scion_sync_origin_link(), public.scion_hide_on_leave() from public, anon, authenticated;

insert into public.character_tables (character_id, table_id, visible)
  select id, table_id, coalesce(visible, false) from public.characters where table_id is not null
  on conflict (character_id, table_id) do update set visible = excluded.visible;

commit;
