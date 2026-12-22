-- Annule 2026-12-22-initiative.sql : efface la piste d'initiative de chaque table. Rien d'autre n'est touché.
begin;
drop table if exists public.initiative_mj, public.initiative_players;
drop function if exists public.scion_initiative_stamp();
drop function if exists public.scion_initiative_publish();
commit;
