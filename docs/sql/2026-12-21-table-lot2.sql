-- =====================================================================
-- Scion v2 · Page Table, lot 2
-- À coller dans Supabase → SQL Editor → Run, en une fois.
-- Tout passe ou rien ne passe (transaction). Le site actuel continue de marcher.
-- Annulation : 2026-12-21-table-lot2-annulation.sql
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 1. Tables : réglages du MJ (renommer, code, archiver, message épinglé,
--    Momentum et Dés Collatéraux communs) et passage du rôle de MJ.
-- ---------------------------------------------------------------------
alter table public.tables add column if not exists archived boolean not null default false;
alter table public.tables add column if not exists pinned_message text;
alter table public.tables add column if not exists momentum integer not null default 0;
alter table public.tables add column if not exists collateraux integer not null default 0;

-- Seul le MJ modifie sa table. Il peut passer le rôle de MJ, mais seulement
-- à un joueur déjà membre de la table.
drop policy if exists tables_update_mj on public.tables;
create policy tables_update_mj on public.tables
  for update
  using (created_by = auth.uid())
  with check (exists (
    select 1 from public.table_members m
    where m.table_id = tables.id and m.user_id = tables.created_by
  ));

-- ---------------------------------------------------------------------
-- 2. Membres : quitter une table (soi-même) ou retirer un joueur (MJ).
--    Aujourd'hui aucune règle ne l'autorise : « Quitter » échoue.
-- ---------------------------------------------------------------------
drop policy if exists members_delete_self_or_mj on public.table_members;
create policy members_delete_self_or_mj on public.table_members
  for delete
  using (
    user_id = auth.uid()
    or exists (select 1 from public.tables t where t.id = table_members.table_id and t.created_by = auth.uid())
  );

-- ---------------------------------------------------------------------
-- 3. Personnages : statut (actif, en retrait, mort, PNJ confié).
-- ---------------------------------------------------------------------
alter table public.characters add column if not exists status text not null default 'actif';
alter table public.characters drop constraint if exists characters_status_check;
alter table public.characters add constraint characters_status_check
  check (status in ('actif', 'retrait', 'mort', 'pnj'));

-- ---------------------------------------------------------------------
-- 4. Un même personnage relié à plusieurs tables, visible ou masqué table par table.
--    La table d'origine (characters.table_id / visible) reste en place pour le site actuel ;
--    chaque personnage existant y est recopié.
-- ---------------------------------------------------------------------
create table if not exists public.character_tables (
  character_id uuid not null references public.characters(id) on delete cascade,
  table_id uuid not null references public.tables(id) on delete cascade,
  visible boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (character_id, table_id)
);
insert into public.character_tables (character_id, table_id, visible)
  select id, table_id, coalesce(visible, false) from public.characters where table_id is not null
  on conflict do nothing;

alter table public.character_tables enable row level security;

-- Le propriétaire du personnage gère ses liens (seulement vers des tables dont il est membre).
drop policy if exists ct_owner_all on public.character_tables;
create policy ct_owner_all on public.character_tables
  for all
  using (exists (select 1 from public.characters c where c.id = character_tables.character_id and c.owner_id = auth.uid()))
  with check (
    exists (select 1 from public.characters c where c.id = character_tables.character_id and c.owner_id = auth.uid())
    and exists (select 1 from public.table_members m where m.table_id = character_tables.table_id and m.user_id = auth.uid())
  );

-- Les membres d'une table voient ses liens.
drop policy if exists ct_select_members on public.character_tables;
create policy ct_select_members on public.character_tables
  for select
  using (exists (select 1 from public.table_members m where m.table_id = character_tables.table_id and m.user_id = auth.uid()));

-- Lecture d'un personnage visible sur une de mes tables, par ce lien.
drop policy if exists characters_select_linked on public.characters;
create policy characters_select_linked on public.characters
  for select
  using (exists (
    select 1 from public.character_tables ct
    join public.table_members m on m.table_id = ct.table_id and m.user_id = auth.uid()
    where ct.character_id = characters.id and ct.visible
  ));

-- ---------------------------------------------------------------------
-- 5. Le MJ voit toutes les fiches de sa table, même masquées (lecture seule).
-- ---------------------------------------------------------------------
drop policy if exists characters_select_mj on public.characters;
create policy characters_select_mj on public.characters
  for select
  using (
    table_id in (select t.id from public.tables t where t.created_by = auth.uid())
    or exists (
      select 1 from public.character_tables ct
      join public.tables t on t.id = ct.table_id and t.created_by = auth.uid()
      where ct.character_id = characters.id
    )
  );

-- ---------------------------------------------------------------------
-- 6. Quête de groupe : un texte par table, écrit par le MJ ou les joueurs ;
--    étapes ajoutées par le MJ, cachées aux joueurs tant qu'il ne les a pas validées.
-- ---------------------------------------------------------------------
create table if not exists public.table_quests (
  table_id uuid primary key references public.tables(id) on delete cascade,
  body text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.table_quests enable row level security;

drop policy if exists quests_members_all on public.table_quests;
create policy quests_members_all on public.table_quests
  for all
  using (exists (select 1 from public.table_members m where m.table_id = table_quests.table_id and m.user_id = auth.uid()))
  with check (exists (select 1 from public.table_members m where m.table_id = table_quests.table_id and m.user_id = auth.uid()));

create table if not exists public.quest_steps (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables(id) on delete cascade,
  body text not null,
  validated boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.quest_steps enable row level security;

drop policy if exists steps_mj_all on public.quest_steps;
create policy steps_mj_all on public.quest_steps
  for all
  using (exists (select 1 from public.tables t where t.id = quest_steps.table_id and t.created_by = auth.uid()))
  with check (exists (select 1 from public.tables t where t.id = quest_steps.table_id and t.created_by = auth.uid()));

drop policy if exists steps_select_validated on public.quest_steps;
create policy steps_select_validated on public.quest_steps
  for select
  using (validated and exists (select 1 from public.table_members m where m.table_id = quest_steps.table_id and m.user_id = auth.uid()));

-- ---------------------------------------------------------------------
-- 7. Affichage en direct (Momentum, Dés Collatéraux, quête) sur la table et les fiches.
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'tables') then
    alter publication supabase_realtime add table public.tables;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'table_quests') then
    alter publication supabase_realtime add table public.table_quests;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'quest_steps') then
    alter publication supabase_realtime add table public.quest_steps;
  end if;
end $$;

commit;
