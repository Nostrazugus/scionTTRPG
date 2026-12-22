-- Annule 2026-12-22-versions-images.sql : efface toutes les versions gardées et ferme l'accès aux images.
-- Registres, fiches, tables et Journal ne sont pas touchés.
-- Supabase interdit d'effacer des fichiers par script : pour les supprimer aussi, ouvrir Storage,
-- puis « Delete bucket » sur scion-images.
begin;
drop trigger if exists registre_daily on public.registres_mj;
drop table if exists public.registre_versions;
drop function if exists public.scion_registre_daily();
drop function if exists public.scion_versions_trim();
drop function if exists public.scion_keep_version(uuid, text, text);
drop policy if exists scion_images_read on storage.objects;
drop policy if exists scion_images_add on storage.objects;
drop policy if exists scion_images_remove on storage.objects;
commit;
notify pgrst, 'reload schema';
