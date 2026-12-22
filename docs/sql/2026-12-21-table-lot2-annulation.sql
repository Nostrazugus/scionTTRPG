-- Annule 2026-12-21-table-lot2.sql et son correctif 2026-12-22-correctif-recursion.sql. Attention : efface les statuts, les liens entre
-- personnages et tables ajoutés depuis, la quête, le message épinglé, le Momentum et les
-- Dés Collatéraux de la table. Les personnages eux-mêmes ne sont pas touchés.
begin;
do $$
begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'tables') then
    alter publication supabase_realtime drop table public.tables;
  end if;
end $$;
drop table if exists public.quest_steps;
drop table if exists public.table_quests;
-- synchro avec l'ancien site (22/12)
drop trigger if exists scion_sync_origin_link on public.characters;
drop trigger if exists scion_hide_on_leave on public.table_members;
drop function if exists public.scion_sync_origin_link();
drop function if exists public.scion_hide_on_leave();
drop policy if exists characters_select_mj on public.characters;
drop policy if exists characters_select_linked on public.characters;
drop table if exists public.character_tables;
-- fonctions du correctif du 22/12
drop function if exists public.scion_char_on_my_mj_table(uuid);
drop function if exists public.scion_char_visible_to_me(uuid);
drop function if exists public.scion_is_member(uuid);
drop function if exists public.scion_owns_character(uuid);
alter table public.characters drop constraint if exists characters_status_check;
alter table public.characters drop column if exists status;
drop policy if exists members_delete_self_or_mj on public.table_members;
drop policy if exists tables_update_mj on public.tables;
alter table public.tables drop column if exists collateraux;
alter table public.tables drop column if exists momentum;
alter table public.tables drop column if exists pinned_message;
alter table public.tables drop column if exists archived;
commit;
