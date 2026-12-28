-- Annule 2026-12-28-joueurs-partis.sql : les personnages repris repartent au nom de leur ancien joueur, masqués.
-- Les copies faites pour le MJ restent, elles aussi au nom de l'ancien joueur. Ce que le MJ a changé dans les fiches est gardé.
begin;

update public.characters c set owner_id = c.former_owner
  where c.former_owner is not null and exists (select 1 from auth.users u where u.id = c.former_owner);

drop trigger if exists scion_characters_to_mj on public.table_members;
drop function if exists public.scion_characters_to_mj();
drop function if exists public.scion_hand_over(uuid, uuid, text);
drop function if exists public.scion_give_character(uuid, uuid, uuid);
drop function if exists public.scion_split_character(uuid, uuid, uuid);

create or replace function public.scion_hide_on_leave() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update characters set visible = false where owner_id = old.user_id and table_id = old.table_id;
  update character_tables ct set visible = false from characters c
    where ct.table_id = old.table_id and c.id = ct.character_id and c.owner_id = old.user_id;
  return old;
end $$;
revoke all on function public.scion_hide_on_leave() from public, anon, authenticated;
drop trigger if exists scion_hide_on_leave on public.table_members;
create trigger scion_hide_on_leave after delete on public.table_members
  for each row execute function public.scion_hide_on_leave();

drop policy if exists scion_images_read_copy on storage.objects;
drop policy if exists scion_images_remove on storage.objects;
create policy scion_images_remove on storage.objects for delete to authenticated using (
  bucket_id = 'scion-images' and (
    (split_part(objects.name, '/', 1) = 'registre' and exists (
      select 1 from public.tables t where t.id::text = split_part(objects.name, '/', 2) and t.created_by = auth.uid()))
    or (split_part(objects.name, '/', 1) = 'personnages' and exists (
      select 1 from public.characters c where c.id::text = split_part(objects.name, '/', 2) and c.owner_id = auth.uid()))));
drop function if exists public.scion_portrait_borrowed(text);

alter table public.characters drop column if exists former_owner;
alter table public.characters drop column if exists former_player;

commit;
notify pgrst, 'reload schema';
