-- Annule 2026-12-23-momentum-des-jets.sql. Les jets et la réserve de Momentum ne sont pas touchés.
begin;
drop function if exists public.scion_apply_momentum(uuid, integer);
alter table public.table_rolls drop column if exists momentum_applied;
commit;
