-- =====================================================================
-- Scion v2 · Versions du registre, images du MJ et portraits des personnages
-- À coller dans Supabase → SQL Editor → Run, en une fois.
-- Tout passe ou rien ne passe (transaction). Registres, fiches, tables et Journal ne sont pas
-- modifiés. Il peut être relancé sans risque.
-- Prérequis : le script du Codex, lot 3 (fonction scion_is_mj).
-- Annulation : 2026-12-22-versions-images-annulation.sql
-- =====================================================================
begin;

-- 1. Copies du registre, pour le MJ de la table seul.
create table if not exists public.registre_versions (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables(id) on delete cascade,
  -- jour : avant la première modification de la journée ; seance : au clic sur « Jouer » ;
  -- retour : avant de revenir à une autre version ; nommee : gardée à la main.
  kind text not null check (kind in ('jour', 'seance', 'retour', 'nommee')),
  label text not null default '' check (length(label) <= 200),
  data jsonb not null,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists registre_versions_table on public.registre_versions (table_id, created_at desc);

alter table public.registre_versions enable row level security;
revoke all on public.registre_versions from anon, authenticated;
grant select, delete on public.registre_versions to authenticated;
drop policy if exists registre_versions_read on public.registre_versions;
create policy registre_versions_read on public.registre_versions for select using (public.scion_is_mj(table_id));
-- Les copies automatiques s'effacent d'elles-mêmes ; seules celles du MJ se suppriment à la main.
drop policy if exists registre_versions_delete on public.registre_versions;
create policy registre_versions_delete on public.registre_versions for delete using (kind = 'nommee' and public.scion_is_mj(table_id));

-- Les 30 dernières copies automatiques de chaque table.
create or replace function public.scion_versions_trim() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from registre_versions v where v.id in (
    select id from registre_versions where table_id = new.table_id and kind <> 'nommee' order by created_at desc, id offset 30);
  return null;
end $$;
drop trigger if exists registre_versions_trim on public.registre_versions;
create trigger registre_versions_trim after insert on public.registre_versions
  for each row when (new.kind <> 'nommee') execute function public.scion_versions_trim();

-- Première modification de la journée (heure de Paris), depuis n'importe quel site.
create or replace function public.scion_registre_daily() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.data is distinct from new.data and old.data <> '{}'::jsonb and not exists (
    select 1 from registre_versions v where v.table_id = old.table_id and v.kind = 'jour'
      and (v.created_at at time zone 'Europe/Paris')::date = (clock_timestamp() at time zone 'Europe/Paris')::date)
  then
    insert into registre_versions (table_id, kind, data) values (old.table_id, 'jour', old.data);
  end if;
  return null;
end $$;
drop trigger if exists registre_daily on public.registres_mj;
create trigger registre_daily after update on public.registres_mj
  for each row execute function public.scion_registre_daily();

-- Garder le registre tel qu'il est en base maintenant.
create or replace function public.scion_keep_version(tid uuid, how text, title text default '') returns uuid
language plpgsql security definer set search_path = public as $$
declare made uuid;
begin
  if not scion_is_mj(tid) or how not in ('seance', 'retour', 'nommee') then
    raise exception 'Réservé au MJ de la table.' using errcode = '42501';
  end if;
  insert into registre_versions (table_id, kind, label, data)
    select tid, how, coalesce(title, ''), r.data from registres_mj r where r.table_id = tid
    returning id into made;
  return made;
end $$;
revoke all on function public.scion_versions_trim(), public.scion_registre_daily(), public.scion_keep_version(uuid, text, text) from public, anon, authenticated;
grant execute on function public.scion_keep_version(uuid, text, text) to authenticated;

-- 2. Images privées : elles ne s'ouvrent qu'avec un compte qui y a droit.
--    registre/<table>/…        : images du MJ, pour lui seul.
--    personnages/<personnage>/… : portrait, pour qui peut lire la fiche.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('scion-images', 'scion-images', false, 4194304, array['image/jpeg'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists scion_images_read on storage.objects;
create policy scion_images_read on storage.objects for select to authenticated using (
  bucket_id = 'scion-images' and (
    (split_part(objects.name, '/', 1) = 'registre' and exists (
      select 1 from public.tables t where t.id::text = split_part(objects.name, '/', 2) and t.created_by = auth.uid()))
    -- Les règles des fiches s'appliquent : une fiche masquée cache aussi son portrait.
    or (split_part(objects.name, '/', 1) = 'personnages' and exists (
      select 1 from public.characters c where c.id::text = split_part(objects.name, '/', 2)))));

drop policy if exists scion_images_add on storage.objects;
create policy scion_images_add on storage.objects for insert to authenticated with check (
  bucket_id = 'scion-images' and (
    (split_part(objects.name, '/', 1) = 'registre' and exists (
      select 1 from public.tables t where t.id::text = split_part(objects.name, '/', 2) and t.created_by = auth.uid()))
    or (split_part(objects.name, '/', 1) = 'personnages' and exists (
      select 1 from public.characters c where c.id::text = split_part(objects.name, '/', 2) and c.owner_id = auth.uid()))));

drop policy if exists scion_images_remove on storage.objects;
create policy scion_images_remove on storage.objects for delete to authenticated using (
  bucket_id = 'scion-images' and (
    (split_part(objects.name, '/', 1) = 'registre' and exists (
      select 1 from public.tables t where t.id::text = split_part(objects.name, '/', 2) and t.created_by = auth.uid()))
    or (split_part(objects.name, '/', 1) = 'personnages' and exists (
      select 1 from public.characters c where c.id::text = split_part(objects.name, '/', 2) and c.owner_id = auth.uid()))));

commit;
notify pgrst, 'reload schema';
