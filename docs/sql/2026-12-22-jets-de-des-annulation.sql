-- Annule 2026-12-22-jets-de-des.sql. Attention : efface l'historique des jets de dés. Rien d'autre n'est touché.
begin;
drop table if exists public.table_rolls;
commit;
