-- =====================================================================
-- Scion · Carte des lieux : son style, et l'image du MJ comme carte
-- À coller dans Supabase → SQL Editor → Run, en une fois.
-- Il contient aussi 2026-12-28-style-carte.sql : lancer celui-ci suffit, que l'autre l'ait été ou non.
-- Tout passe ou rien ne passe (transaction). Aucune donnée ne change. Il peut être relancé sans risque.
-- Annulation : 2026-12-28-image-carte-annulation.sql
-- =====================================================================
begin;

-- 1. Le style de la carte, dans une colonne vide au départ. Seul le MJ modifie sa table, comme avant.
alter table public.tables add column if not exists map_style jsonb;
alter table public.tables drop constraint if exists tables_map_style_check;
alter table public.tables add constraint tables_map_style_check
  check (map_style is null or (jsonb_typeof(map_style) = 'object' and length(map_style::text) <= 500));

-- 2. L'image, privée : carte/<table>/… Le MJ l'ajoute, la voit et l'efface.
--    Les joueurs de la table l'ouvrent tant que le MJ la montre à la place de la carte du monde.
drop policy if exists scion_images_carte_read on storage.objects;
create policy scion_images_carte_read on storage.objects for select to authenticated using (
  bucket_id = 'scion-images' and split_part(objects.name, '/', 1) = 'carte' and exists (
    select 1 from public.tables t where t.id::text = split_part(objects.name, '/', 2) and (
      t.created_by = auth.uid()
      or (t.map_style->>'surImage' = 'true' and t.map_style->'image'->>'path' = objects.name
        and exists (select 1 from public.table_members m where m.table_id = t.id and m.user_id = auth.uid())))));

drop policy if exists scion_images_carte_add on storage.objects;
create policy scion_images_carte_add on storage.objects for insert to authenticated with check (
  bucket_id = 'scion-images' and split_part(objects.name, '/', 1) = 'carte' and exists (
    select 1 from public.tables t where t.id::text = split_part(objects.name, '/', 2) and t.created_by = auth.uid()));

drop policy if exists scion_images_carte_remove on storage.objects;
create policy scion_images_carte_remove on storage.objects for delete to authenticated using (
  bucket_id = 'scion-images' and split_part(objects.name, '/', 1) = 'carte' and exists (
    select 1 from public.tables t where t.id::text = split_part(objects.name, '/', 2) and t.created_by = auth.uid()));

commit;
notify pgrst, 'reload schema';
