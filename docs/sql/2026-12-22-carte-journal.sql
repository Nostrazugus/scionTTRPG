-- =====================================================================
-- Scion v2 · Journal : carte des lieux révélés, lieux d'un article, lieux suggérés au MJ
-- À coller dans Supabase → SQL Editor → Run, en une fois.
-- Tout passe ou rien ne passe (transaction). Aucun article ni aucune révélation n'est modifié :
-- les lieux déjà révélés restent sans épingle. Il peut être relancé sans risque.
-- Prérequis : 2026-12-22-journal.sql
-- Annulation : 2026-12-22-carte-journal-annulation.sql
-- =====================================================================
begin;

-- 1. La place d'un lieu révélé, si le MJ la montre. Elle se lit comme le reste de la révélation.
alter table public.journal_reveals add column if not exists lat double precision;
alter table public.journal_reveals add column if not exists lng double precision;
alter table public.journal_reveals drop constraint if exists journal_reveals_place_check;
alter table public.journal_reveals add constraint journal_reveals_place_check
  check ((lat is null and lng is null) or (kind = 'lieu' and lat is not null and lng is not null and lat between -90 and 90 and lng between -360 and 360));

-- 2. Les lieux dont parle un article.
create table if not exists public.journal_entry_places (
  entry_id uuid not null references public.journal_entries(id) on delete cascade,
  reveal_id uuid not null references public.journal_reveals(id) on delete cascade,
  primary key (entry_id, reveal_id)
);
create index if not exists journal_entry_places_reveal on public.journal_entry_places (reveal_id);
alter table public.journal_entry_places enable row level security;
revoke all on public.journal_entry_places from anon, authenticated;
grant select, insert, delete on public.journal_entry_places to authenticated;
-- Lire : il faut pouvoir lire l'article ET le lieu. Les règles de ces deux tables s'appliquent ici.
drop policy if exists journal_entry_places_read on public.journal_entry_places;
create policy journal_entry_places_read on public.journal_entry_places for select to authenticated
  using (exists (select 1 from public.journal_entries e where e.id = entry_id)
    and exists (select 1 from public.journal_reveals r where r.id = reveal_id));
-- Relier et délier : l'auteur de l'article ou le MJ, avec un lieu de la même table qu'il connaît.
drop policy if exists journal_entry_places_add on public.journal_entry_places;
create policy journal_entry_places_add on public.journal_entry_places for insert to authenticated
  with check (exists (select 1 from public.journal_entries e join public.journal_reveals r on r.table_id = e.table_id
    where e.id = entry_id and r.id = reveal_id and r.kind = 'lieu' and (e.author_id = auth.uid() or public.scion_is_mj(e.table_id))));
drop policy if exists journal_entry_places_remove on public.journal_entry_places;
create policy journal_entry_places_remove on public.journal_entry_places for delete to authenticated
  using (exists (select 1 from public.journal_entries e where e.id = entry_id and (e.author_id = auth.uid() or public.scion_is_mj(e.table_id))));

-- 3. Les lieux qu'un joueur suggère. Lui et le MJ les voient, personne d'autre.
create table if not exists public.journal_suggestions (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 200),
  words text not null default '' check (length(words) <= 5000),
  lat double precision,
  lng double precision,
  -- L'article à relier au lieu quand il sera révélé.
  entry_id uuid references public.journal_entries(id) on delete set null,
  status text not null default 'attente' check (status in ('attente', 'revele', 'refuse')),
  created_at timestamptz not null default clock_timestamp(),
  check ((lat is null and lng is null) or (lat is not null and lng is not null and lat between -90 and 90 and lng between -360 and 360))
);
create index if not exists journal_suggestions_table on public.journal_suggestions (table_id, created_at desc);
alter table public.journal_suggestions enable row level security;
revoke all on public.journal_suggestions from anon, authenticated;
grant select, delete on public.journal_suggestions to authenticated;
grant insert (table_id, name, words, lat, lng) on public.journal_suggestions to authenticated;
drop policy if exists journal_suggestions_read on public.journal_suggestions;
create policy journal_suggestions_read on public.journal_suggestions for select to authenticated
  using (author_id = auth.uid() or public.scion_is_mj(table_id));
drop policy if exists journal_suggestions_add on public.journal_suggestions;
create policy journal_suggestions_add on public.journal_suggestions for insert to authenticated
  with check (author_id = auth.uid() and public.scion_is_member(table_id));
drop policy if exists journal_suggestions_remove on public.journal_suggestions;
create policy journal_suggestions_remove on public.journal_suggestions for delete to authenticated using (author_id = auth.uid());

-- Le lieu du Registre créé d'après une suggestion : lisible par le MJ seul. Pour le joueur,
-- la suggestion reste « en attente » jusqu'à ce que le lieu lui soit révélé.
create table if not exists public.journal_suggestion_places (
  suggestion_id uuid primary key references public.journal_suggestions(id) on delete cascade,
  source text not null check (length(source) between 1 and 200)
);
alter table public.journal_suggestion_places enable row level security;
revoke all on public.journal_suggestion_places from anon, authenticated;
grant select on public.journal_suggestion_places to authenticated;
drop policy if exists journal_suggestion_places_read on public.journal_suggestion_places;
create policy journal_suggestion_places_read on public.journal_suggestion_places for select to authenticated
  using (exists (select 1 from public.journal_suggestions s where s.id = suggestion_id and public.scion_is_mj(s.table_id)));

-- Interne : une suggestion dont le lieu est révélé à son auteur le dit, et relie son article.
create or replace function public.scion_settle_suggestions(tid uuid, src text) returns void
language plpgsql security definer set search_path = public as $$
begin
  with seen as (
    select s.id, s.entry_id, s.author_id, r.id as reveal
    from journal_suggestions s
    join journal_suggestion_places p on p.suggestion_id = s.id and p.source = src
    join journal_reveals r on r.table_id = s.table_id and r.kind = 'lieu' and r.source = src
    where s.table_id = tid and s.status <> 'refuse' and (r.everyone or exists (
      select 1 from journal_reveal_targets t join characters c on c.id = t.character_id where t.reveal_id = r.id and c.owner_id = s.author_id))
  ), linked as (
    insert into journal_entry_places (entry_id, reveal_id)
      select e.id, seen.reveal from seen join journal_entries e on e.id = seen.entry_id and e.table_id = tid and e.author_id = seen.author_id
      where exists (select 1 from journal_suggestions s where s.id = seen.id and s.status = 'attente')
      on conflict do nothing
  )
  update journal_suggestions s set status = 'revele' from seen where s.id = seen.id and s.status = 'attente';
end $$;

-- Le joueur : l'article qu'il vient de publier parle du lieu qu'il a suggéré.
create or replace function public.scion_suggestion_entry(sid uuid, entry uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s journal_suggestions;
begin
  update journal_suggestions x set entry_id = entry
    where x.id = sid and x.author_id = auth.uid()
      and exists (select 1 from journal_entries e where e.id = entry and e.author_id = auth.uid() and e.table_id = x.table_id)
    returning * into s;
  -- Retirée depuis : rien à relier.
  if not found then return; end if;
  -- Révélé pendant l'écriture : le lien se fait maintenant.
  if s.status = 'revele' then
    insert into journal_entry_places (entry_id, reveal_id)
      select entry, r.id from journal_suggestion_places p
      join journal_reveals r on r.table_id = s.table_id and r.kind = 'lieu' and r.source = p.source
      where p.suggestion_id = sid and (r.everyone or scion_reveal_for_me(r.id))
      on conflict do nothing;
  end if;
end $$;

-- Le MJ : la suggestion est devenue ce lieu de son Registre.
create or replace function public.scion_suggestion_take(sid uuid, src text) returns void
language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  select s.table_id into tid from journal_suggestions s where s.id = sid and s.status = 'attente' and scion_is_mj(s.table_id);
  if not found then
    raise exception 'Cette suggestion a été retirée ou déjà traitée.' using errcode = '42501';
  end if;
  insert into journal_suggestion_places (suggestion_id, source) values (sid, src)
    on conflict (suggestion_id) do update set source = excluded.source;
  perform scion_settle_suggestions(tid, src);
end $$;

-- Le MJ : la suggestion n'est pas retenue.
create or replace function public.scion_suggestion_refuse(sid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update journal_suggestions s set status = 'refuse' where s.id = sid and s.status = 'attente' and scion_is_mj(s.table_id);
  if not found then
    raise exception 'Cette suggestion a été retirée ou déjà traitée.' using errcode = '42501';
  end if;
end $$;

-- 4. Révéler accepte une position. Sans elle, le lieu est révélé sans son emplacement.
drop function if exists public.scion_reveal(uuid, text, text, text, text, text, text, uuid[]);
create or replace function public.scion_reveal(
  tid uuid, what text, src text, name text, role text default '', words text default '', picture text default null, chars uuid[] default null,
  at_lat double precision default null, at_lng double precision default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  made uuid;
  whole boolean := coalesce(cardinality(chars), 0) = 0;
begin
  if not scion_is_mj(tid) then
    raise exception 'Réservé au MJ de la table.' using errcode = '42501';
  end if;
  if not whole and exists (select 1 from unnest(chars) c(id)
    where not exists (select 1 from character_tables ct where ct.character_id = c.id and ct.table_id = tid)) then
    raise exception 'Un de ces personnages n''est pas dans la table.' using errcode = '23503';
  end if;
  insert into journal_reveals (table_id, kind, source, title, subtitle, body, image, everyone, lat, lng)
    values (tid, what, src, name, coalesce(role, ''), coalesce(words, ''), picture, whole, at_lat, at_lng)
    on conflict (table_id, kind, source) do update set title = excluded.title, subtitle = excluded.subtitle,
      body = excluded.body, image = excluded.image, everyone = excluded.everyone, lat = excluded.lat, lng = excluded.lng, updated_at = clock_timestamp()
    returning id into made;
  delete from journal_reveal_targets t where t.reveal_id = made;
  if not whole then
    insert into journal_reveal_targets (reveal_id, character_id) select distinct made, c.id from unnest(chars) c(id);
  end if;
  if what = 'lieu' then perform scion_settle_suggestions(tid, src); end if;
  return made;
end $$;

revoke all on function public.scion_settle_suggestions(uuid, text), public.scion_suggestion_entry(uuid, uuid),
  public.scion_suggestion_take(uuid, text), public.scion_suggestion_refuse(uuid),
  public.scion_reveal(uuid, text, text, text, text, text, text, uuid[], double precision, double precision) from public, anon, authenticated;
grant execute on function public.scion_suggestion_entry(uuid, uuid), public.scion_suggestion_take(uuid, text), public.scion_suggestion_refuse(uuid),
  public.scion_reveal(uuid, text, text, text, text, text, text, uuid[], double precision, double precision) to authenticated;

-- 5. Diffusion en direct (elle suit les mêmes règles de lecture).
do $$
declare one text;
begin
  foreach one in array array['journal_entry_places', 'journal_suggestions'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = one) then
      execute format('alter publication supabase_realtime add table public.%I', one);
    end if;
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';
