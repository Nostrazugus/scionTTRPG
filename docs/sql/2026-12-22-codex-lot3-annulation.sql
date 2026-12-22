-- Annule 2026-12-22-codex-lot3.sql. Attention : efface les favoris, les notes, les règles maison,
-- les entrées masquées et les signalements du Codex. Rien d'autre n'est touché.
begin;
drop table if exists public.codex_reports;
drop table if exists public.codex_hidden;
drop table if exists public.codex_house_rules;
drop table if exists public.codex_notes;
drop table if exists public.codex_favorites;
drop function if exists public.scion_is_mj(uuid);
commit;
