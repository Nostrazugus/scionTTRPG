-- Annule 2026-12-22-envois-mj.sql. Attention : efface l'historique des envois du MJ.
-- Les Conditions et l'XP déjà arrivées sur les fiches y restent.
begin;
drop table if exists public.character_sends;
drop function if exists public.scion_send_forward();
commit;
