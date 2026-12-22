-- =====================================================================
-- Scion v2 · Lanceur de dés : jets partagés avec la table
-- À coller dans Supabase → SQL Editor → Run, en une fois.
-- Tout passe ou rien ne passe (transaction). Il n'ajoute qu'un tableau, table_rolls :
-- fiches, tables, Codex et Journal ne sont pas modifiés. Il peut être relancé sans risque.
-- Prérequis : le script du Codex, lot 3 (fonctions scion_is_member et scion_is_mj).
-- Annulation : 2026-12-22-jets-de-des-annulation.sql
-- =====================================================================
begin;

create table if not exists public.table_rolls (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  character_name text not null check (length(character_name) between 1 and 200),
  title text not null default '' check (length(title) <= 60),
  label text not null default '' check (length(label) <= 200),
  audience text not null,
  dice jsonb not null check (jsonb_typeof(dice) = 'array' and length(dice::text) <= 20000),
  setup jsonb not null check (jsonb_typeof(setup) = 'object' and length(setup::text) <= 2000),
  created_at timestamptz not null default now()
);
-- « tous » : toute la table ; « mj » : l'auteur du jet et le MJ ; « choix » : le MJ et les joueurs cochés (viewers).
alter table public.table_rolls add column if not exists viewers uuid[] not null default '{}';
alter table public.table_rolls drop constraint if exists table_rolls_audience_check;
alter table public.table_rolls add constraint table_rolls_audience_check check (
  audience in ('tous', 'mj') and cardinality(viewers) = 0
  or audience = 'choix' and cardinality(viewers) between 1 and 50);
create index if not exists table_rolls_recent on public.table_rolls (table_id, created_at desc);

alter table public.table_rolls enable row level security;

-- Seul le MJ choisit des joueurs. Un jet envoyé ne se modifie pas, et seul le MJ peut le supprimer ; l'auteur et l'heure sont posés par la base.
revoke all on public.table_rolls from anon, authenticated;
grant select, delete on public.table_rolls to authenticated;
grant insert (id, table_id, character_name, title, label, audience, viewers, dice, setup) on public.table_rolls to authenticated;

drop policy if exists table_rolls_read on public.table_rolls;
create policy table_rolls_read on public.table_rolls for select
  using (author_id = auth.uid() or public.scion_is_mj(table_id)
    or ((audience = 'tous' or auth.uid() = any (viewers)) and public.scion_is_member(table_id)));

drop policy if exists table_rolls_send on public.table_rolls;
create policy table_rolls_send on public.table_rolls for insert
  with check (author_id = auth.uid() and
    (public.scion_is_mj(table_id) or (audience <> 'choix' and public.scion_is_member(table_id))));

drop policy if exists table_rolls_delete on public.table_rolls;
create policy table_rolls_delete on public.table_rolls for delete
  using (public.scion_is_mj(table_id));

-- Diffusion en direct (elle suit les mêmes règles de lecture).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'table_rolls') then
    alter publication supabase_realtime add table public.table_rolls;
  end if;
end $$;

commit;
