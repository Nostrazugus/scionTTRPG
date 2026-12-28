-- Annule 2026-12-28-image-carte.sql : le style de chaque carte est effacé et l'accès aux images de carte est fermé.
-- Lieux, registres et Journal ne changent pas. Les fichiers restent dans Storage, dossier « carte » de scion-images.
begin;
drop policy if exists scion_images_carte_read on storage.objects;
drop policy if exists scion_images_carte_add on storage.objects;
drop policy if exists scion_images_carte_remove on storage.objects;
alter table public.tables drop constraint if exists tables_map_style_check;
alter table public.tables drop column if exists map_style;
commit;
notify pgrst, 'reload schema';
