-- Annule 2026-12-28-style-carte.sql. Le style choisi pour chaque carte est effacé ; le reste ne change pas.
begin;
alter table public.tables drop constraint if exists tables_map_style_check;
alter table public.tables drop column if exists map_style;
commit;
