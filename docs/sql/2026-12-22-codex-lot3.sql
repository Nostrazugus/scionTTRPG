-- =====================================================================
-- Scion v2 · Codex, lot 3 : favoris, notes, règles maison, entrées masquées, signalements
-- À coller dans Supabase → SQL Editor → Run, en une fois.
-- Tout passe ou rien ne passe (transaction). Il n'ajoute que cinq tableaux :
-- fiches, tables et Journal ne sont pas modifiés. Il peut être relancé sans risque.
-- Prérequis : le correctif du 22/12 (fonction scion_is_member).
-- Annulation : 2026-12-22-codex-lot3-annulation.sql
-- =====================================================================
begin;

-- « Suis-je le MJ de cette table ? » sans relancer les règles d'accès des tables.
create or replace function public.scion_is_mj(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tables t where t.id = tid and t.created_by = auth.uid())
$$;
revoke all on function public.scion_is_mj(uuid) from public, anon;
grant execute on function public.scion_is_mj(uuid) to authenticated;

-- « entry » est l'adresse de l'entrée (spheres/beaute) ; « entry_name » sert à la retrouver
-- si elle change de nom dans le Sheet.

-- 1. Favoris : chacun les siens.
create table if not exists public.codex_favorites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry text not null check (length(entry) between 1 and 200),
  entry_name text not null check (length(entry_name) <= 300),
  created_at timestamptz not null default now(),
  primary key (user_id, entry)
);

-- 2. Notes : lisibles par leur auteur seulement, pas même par le MJ.
create table if not exists public.codex_notes (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry text not null check (length(entry) between 1 and 200),
  entry_name text not null check (length(entry_name) <= 300),
  body text not null check (length(body) between 1 and 10000),
  updated_at timestamptz not null default now(),
  primary key (user_id, entry)
);

-- 3. Règles maison : le MJ écrit, sa table lit.
create table if not exists public.codex_house_rules (
  table_id uuid not null references public.tables(id) on delete cascade,
  entry text not null check (length(entry) between 1 and 200),
  entry_name text not null check (length(entry_name) <= 300),
  body text not null check (length(body) between 1 and 10000),
  updated_at timestamptz not null default now(),
  primary key (table_id, entry)
);

-- 4. Entrées masquées pour une table.
create table if not exists public.codex_hidden (
  table_id uuid not null references public.tables(id) on delete cascade,
  entry text not null check (length(entry) between 1 and 200),
  entry_name text not null check (length(entry_name) <= 300),
  primary key (table_id, entry)
);

-- 5. Signalements d'erreurs : lus par leur auteur et par le MJ de la table.
create table if not exists public.codex_reports (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry text not null check (length(entry) between 1 and 200),
  entry_name text not null check (length(entry_name) <= 300),
  body text not null check (length(body) between 1 and 2000),
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists codex_reports_table on public.codex_reports (table_id, done);

alter table public.codex_favorites enable row level security;
alter table public.codex_notes enable row level security;
alter table public.codex_house_rules enable row level security;
alter table public.codex_hidden enable row level security;
alter table public.codex_reports enable row level security;

-- Rien pour les visiteurs non connectés ; d'un signalement, seule la case « corrigé » se modifie.
revoke all on public.codex_favorites, public.codex_notes, public.codex_house_rules,
  public.codex_hidden, public.codex_reports from anon, authenticated;
grant select, insert, update, delete on public.codex_favorites, public.codex_notes,
  public.codex_house_rules, public.codex_hidden to authenticated;
grant select, insert, delete on public.codex_reports to authenticated;
grant update (done) on public.codex_reports to authenticated;

drop policy if exists codex_favorites_own on public.codex_favorites;
create policy codex_favorites_own on public.codex_favorites for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists codex_notes_own on public.codex_notes;
create policy codex_notes_own on public.codex_notes for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists codex_house_rules_read on public.codex_house_rules;
create policy codex_house_rules_read on public.codex_house_rules for select
  using (public.scion_is_member(table_id) or public.scion_is_mj(table_id));
drop policy if exists codex_house_rules_mj on public.codex_house_rules;
create policy codex_house_rules_mj on public.codex_house_rules for all
  using (public.scion_is_mj(table_id)) with check (public.scion_is_mj(table_id));

drop policy if exists codex_hidden_read on public.codex_hidden;
create policy codex_hidden_read on public.codex_hidden for select
  using (public.scion_is_member(table_id) or public.scion_is_mj(table_id));
drop policy if exists codex_hidden_mj on public.codex_hidden;
create policy codex_hidden_mj on public.codex_hidden for all
  using (public.scion_is_mj(table_id)) with check (public.scion_is_mj(table_id));

drop policy if exists codex_reports_read on public.codex_reports;
create policy codex_reports_read on public.codex_reports for select
  using (author_id = auth.uid() or public.scion_is_mj(table_id));
drop policy if exists codex_reports_send on public.codex_reports;
create policy codex_reports_send on public.codex_reports for insert
  with check (author_id = auth.uid() and not done
    and (public.scion_is_member(table_id) or public.scion_is_mj(table_id)));
drop policy if exists codex_reports_done on public.codex_reports;
create policy codex_reports_done on public.codex_reports for update
  using (public.scion_is_mj(table_id)) with check (public.scion_is_mj(table_id));
drop policy if exists codex_reports_delete on public.codex_reports;
create policy codex_reports_delete on public.codex_reports for delete
  using (author_id = auth.uid() or public.scion_is_mj(table_id));

commit;
