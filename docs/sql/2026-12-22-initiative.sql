-- =====================================================================
-- Scion v2 · Piste d'initiative
-- À coller dans Supabase → SQL Editor → Run, en une fois.
-- Tout passe ou rien ne passe (transaction). Il n'ajoute que la piste : fiches, tables, jets,
-- envois, Codex et Journal ne sont pas modifiés. Il peut être relancé sans risque.
-- Prérequis : le script du Codex, lot 3 (fonctions scion_is_member et scion_is_mj).
-- Annulation : 2026-12-22-initiative-annulation.sql
-- =====================================================================
begin;

-- La piste complète, pour le MJ seul. Une par table ; « track » est vide quand il n'y a pas de combat.
create table if not exists public.initiative_mj (
  table_id uuid primary key references public.tables(id) on delete cascade,
  track jsonb check (track is null or (jsonb_typeof(track) = 'object' and length(track::text) <= 50000
    and coalesce(jsonb_typeof(track->'slots') = 'array' and jsonb_typeof(track->'fighters') = 'array', false))),
  updated_at timestamptz not null default now()
);
-- La même pour les joueurs, sans les noms cachés. La base la remplit elle-même.
create table if not exists public.initiative_players (
  table_id uuid primary key references public.tables(id) on delete cascade,
  track jsonb,
  updated_at timestamptz not null default now()
);

alter table public.initiative_mj enable row level security;
alter table public.initiative_players enable row level security;
revoke all on public.initiative_mj, public.initiative_players from anon, authenticated;
grant select, insert (table_id, track), update (track) on public.initiative_mj to authenticated;
grant select on public.initiative_players to authenticated;

drop policy if exists initiative_mj_read on public.initiative_mj;
create policy initiative_mj_read on public.initiative_mj for select using (public.scion_is_mj(table_id));
drop policy if exists initiative_mj_insert on public.initiative_mj;
create policy initiative_mj_insert on public.initiative_mj for insert with check (public.scion_is_mj(table_id));
drop policy if exists initiative_mj_update on public.initiative_mj;
create policy initiative_mj_update on public.initiative_mj for update
  using (public.scion_is_mj(table_id)) with check (public.scion_is_mj(table_id));

drop policy if exists initiative_players_read on public.initiative_players;
create policy initiative_players_read on public.initiative_players for select
  using (public.scion_is_member(table_id) or public.scion_is_mj(table_id));

create or replace function public.scion_initiative_stamp() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;

-- Copie pour les joueurs : un PNJ dont le nom n'est pas montré devient « PNJ ».
create or replace function public.scion_initiative_publish() returns trigger
language plpgsql security definer set search_path = public as $$
declare seen jsonb;
begin
  if new.track is not null then
    select coalesce(jsonb_agg(jsonb_build_object('id', f->'id', 'side', f->'side', 'shown', f->'shown',
      'name', case when f->>'side' = 'pj' or f->'shown' = 'true'::jsonb then f->'name' else '"PNJ"'::jsonb end) order by n), '[]'::jsonb)
      into seen from jsonb_array_elements(new.track->'fighters') with ordinality as x(f, n);
    seen := jsonb_build_object('round', new.track->'round', 'current', new.track->'current', 'slots', new.track->'slots', 'fighters', seen);
  end if;
  insert into initiative_players (table_id, track, updated_at) values (new.table_id, seen, new.updated_at)
    on conflict (table_id) do update set track = excluded.track, updated_at = excluded.updated_at;
  return null;
end $$;
revoke all on function public.scion_initiative_stamp(), public.scion_initiative_publish() from public, anon, authenticated;

drop trigger if exists initiative_stamp on public.initiative_mj;
create trigger initiative_stamp before insert or update on public.initiative_mj
  for each row execute function public.scion_initiative_stamp();
drop trigger if exists initiative_publish on public.initiative_mj;
create trigger initiative_publish after insert or update on public.initiative_mj
  for each row execute function public.scion_initiative_publish();

-- Diffusion en direct (elle suit les mêmes règles de lecture).
do $$
declare t text;
begin
  foreach t in array array['initiative_mj', 'initiative_players'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

commit;
