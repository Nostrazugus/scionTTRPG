-- =====================================================================
-- Scion · Style de la carte des lieux, propre à chaque table
-- À coller dans Supabase → SQL Editor → Run, en une fois.
-- Tout passe ou rien ne passe (transaction). Il ajoute une colonne vide : aucune table ne change,
-- et les règles d'accès restent les mêmes (seul le MJ modifie sa table). Il peut être relancé sans risque.
-- Annulation : 2026-12-28-style-carte-annulation.sql
-- =====================================================================
begin;

alter table public.tables add column if not exists map_style jsonb;
alter table public.tables drop constraint if exists tables_map_style_check;
alter table public.tables add constraint tables_map_style_check
  check (map_style is null or (jsonb_typeof(map_style) = 'object' and length(map_style::text) <= 500));

commit;
