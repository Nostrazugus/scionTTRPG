-- =====================================================================
-- Scion v2 · Conditions et XP envoyées par le MJ aux personnages
-- À coller dans Supabase → SQL Editor → Run, en une fois.
-- Tout passe ou rien ne passe (transaction). Il n'ajoute qu'un tableau, character_sends :
-- fiches, tables, jets, Codex et Journal ne sont pas modifiés. Il peut être relancé sans risque.
-- Prérequis : le correctif du 22/12 et le Codex, lot 3 (fonctions scion_owns_character et scion_is_mj).
-- Annulation : 2026-12-22-envois-mj-annulation.sql
-- =====================================================================
begin;

create table if not exists public.character_sends (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables(id) on delete cascade,
  character_id uuid not null references public.characters(id) on delete cascade,
  content jsonb not null,
  status text not null default 'envoye' check (status in ('envoye', 'recu', 'fini')),
  created_at timestamptz not null default now()
);
-- Une Condition a un nom ; de l'XP, un nombre entier de 1 à 999.
alter table public.character_sends drop constraint if exists character_sends_content_check;
alter table public.character_sends add constraint character_sends_content_check check (
  coalesce(jsonb_typeof(content) = 'object' and length(content::text) <= 10000 and case content->>'kind'
    when 'condition' then length(content->>'name') between 1 and 120
      and jsonb_typeof(content->'effet') = 'string' and jsonb_typeof(content->'resolution') = 'string'
    when 'xp' then jsonb_typeof(content->'amount') = 'number' and content->>'amount' ~ '^[1-9][0-9]{0,2}$'
      and length(content->>'label') <= 120
    else false end, false));
create index if not exists character_sends_table on public.character_sends (table_id, created_at desc);
create index if not exists character_sends_character on public.character_sends (character_id, created_at desc);

alter table public.character_sends enable row level security;

-- Le contenu ne se modifie jamais ; seul l'état change. L'identifiant, l'état de départ et l'heure sont posés par la base.
revoke all on public.character_sends from anon, authenticated;
grant select, delete on public.character_sends to authenticated;
grant insert (table_id, character_id, content) on public.character_sends to authenticated;
grant update (status) on public.character_sends to authenticated;

-- Lire : le MJ de la table et le joueur du personnage, personne d'autre.
drop policy if exists character_sends_read on public.character_sends;
create policy character_sends_read on public.character_sends for select
  using (public.scion_is_mj(table_id) or public.scion_owns_character(character_id));

-- Envoyer : le MJ, à un personnage de sa table.
drop policy if exists character_sends_send on public.character_sends;
create policy character_sends_send on public.character_sends for insert
  with check (public.scion_is_mj(table_id) and exists (
    select 1 from public.character_tables ct
    where ct.character_id = character_sends.character_id and ct.table_id = character_sends.table_id));

-- Annuler : le MJ, tant que la fiche ne l'a pas reçu.
drop policy if exists character_sends_cancel on public.character_sends;
create policy character_sends_cancel on public.character_sends for delete
  using (public.scion_is_mj(table_id) and status = 'envoye');

-- Changer l'état : le joueur du personnage, et jamais en arrière.
drop policy if exists character_sends_mark on public.character_sends;
create policy character_sends_mark on public.character_sends for update
  using (public.scion_owns_character(character_id))
  with check (public.scion_owns_character(character_id));

create or replace function public.scion_send_forward() returns trigger
language plpgsql set search_path = public as $$
declare steps constant text[] := array['envoye', 'recu', 'fini'];
begin
  if array_position(steps, new.status) < array_position(steps, old.status) then
    raise exception 'un envoi ne revient pas en arrière';
  end if;
  return new;
end $$;
revoke all on function public.scion_send_forward() from public, anon, authenticated;
drop trigger if exists character_sends_forward on public.character_sends;
create trigger character_sends_forward before update on public.character_sends
  for each row execute function public.scion_send_forward();

-- Diffusion en direct (elle suit les mêmes règles de lecture).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'character_sends') then
    alter publication supabase_realtime add table public.character_sends;
  end if;
end $$;

commit;
