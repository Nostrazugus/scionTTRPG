-- =====================================================================
-- Scion v2 · Journal : genres d'article, textes cachés, brouillons, réponses, réactions, « Révélés »
-- À coller dans Supabase → SQL Editor → Run, en une fois.
-- Tout passe ou rien ne passe (transaction). Les articles et commentaires existants gardent leur
-- texte, leur date et leurs images, et restent visibles de toute la table. L'ancien Journal continue
-- de fonctionner. Fiches et registres ne sont pas modifiés. Il peut être relancé sans risque.
-- Prérequis : le correctif du 22/12 (scion_is_member, scion_owns_character), le Codex, lot 3
-- (scion_is_mj) et le script des images (espace scion-images).
-- Annulation : 2026-12-22-journal-annulation.sql
-- =====================================================================
begin;

-- 1. Articles.
alter table public.journal_entries add column if not exists kind text not null default 'recit';
alter table public.journal_entries add column if not exists session_date date;
-- tous : la table ; mj : l'auteur et le MJ ; cache : préparé par le MJ, pas encore révélé.
alter table public.journal_entries add column if not exists visibility text not null default 'tous';
-- Le personnage qui signe, pour ouvrir sa fiche. Son nom reste dans signed_as.
alter table public.journal_entries add column if not exists signed_character uuid references public.characters(id) on delete set null;
alter table public.journal_entries drop constraint if exists journal_entries_kind_check;
alter table public.journal_entries add constraint journal_entries_kind_check check (kind in ('recit', 'intime', 'lettre', 'note'));
alter table public.journal_entries drop constraint if exists journal_entries_visibility_check;
alter table public.journal_entries add constraint journal_entries_visibility_check check (visibility in ('tous', 'mj', 'cache'));
create index if not exists journal_entries_table on public.journal_entries (table_id, created_at desc);

-- Révéler un texte le date du moment, pour qu'il apparaisse comme nouveau chez les joueurs.
-- On ne signe qu'avec un de ses personnages.
create or replace function public.scion_entry_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if old.visibility <> 'tous' and new.visibility = 'tous' then
      new.created_at := clock_timestamp();
      new.updated_at := new.created_at;
    end if;
    if new.signed_character is not distinct from old.signed_character then return new; end if;
  end if;
  if new.signed_character is not null and not scion_owns_character(new.signed_character) then
    new.signed_character := null;
  end if;
  return new;
end $$;
drop trigger if exists journal_entry_before on public.journal_entries;
create trigger journal_entry_before before insert or update on public.journal_entries
  for each row execute function public.scion_entry_before();

-- Lire : la table pour un article public ; sinon l'auteur et le MJ. Commentaires, réactions et images suivent.
drop policy if exists entries_select_members on public.journal_entries;
create policy entries_select_members on public.journal_entries for select to authenticated
  using (public.scion_is_member(table_id) and (visibility = 'tous' or author_id = auth.uid() or public.scion_is_mj(table_id)));

-- Écrire : en son nom, sur une table dont on est membre. Seul le MJ prépare un texte caché.
drop policy if exists entries_insert_members on public.journal_entries;
create policy entries_insert_members on public.journal_entries for insert to authenticated
  with check (author_id = auth.uid() and public.scion_is_member(table_id) and (visibility <> 'cache' or public.scion_is_mj(table_id)));
drop policy if exists entries_update_own on public.journal_entries;
create policy entries_update_own on public.journal_entries for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid() and public.scion_is_member(table_id) and (visibility <> 'cache' or public.scion_is_mj(table_id)));

-- Retirer : le MJ, en plus de l'auteur (règle existante).
drop policy if exists entries_delete_mj on public.journal_entries;
create policy entries_delete_mj on public.journal_entries for delete to authenticated using (public.scion_is_mj(table_id));

-- L'article épinglé est noté sur la table, que seul le MJ modifie.
alter table public.tables add column if not exists pinned_entry uuid;

-- 2. Commentaires : réponses et modification.
alter table public.journal_comments add column if not exists parent_id uuid references public.journal_comments(id) on delete set null;
alter table public.journal_comments add column if not exists updated_at timestamptz;
create index if not exists journal_comments_entry on public.journal_comments (entry_id, created_at);

-- Une réponse reste sous le même article, sur un seul niveau. La base date elle-même les modifications.
create or replace function public.scion_comment_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare up journal_comments;
begin
  if tg_op = 'UPDATE' then
    if new.body is distinct from old.body then new.updated_at := clock_timestamp(); end if;
    return new;
  end if;
  new.updated_at := null;
  if new.parent_id is not null then
    select * into up from journal_comments c where c.id = new.parent_id and c.entry_id = new.entry_id;
    if not found then
      raise exception 'Ce commentaire n''existe plus.' using errcode = '23503';
    end if;
    new.parent_id := coalesce(up.parent_id, up.id);
  end if;
  return new;
end $$;
drop trigger if exists journal_comment_before on public.journal_comments;
create trigger journal_comment_before before insert or update on public.journal_comments
  for each row execute function public.scion_comment_before();

-- Seul le texte se modifie, par son auteur.
revoke update on public.journal_comments from anon, authenticated;
grant update (body) on public.journal_comments to authenticated;
drop policy if exists comments_update_own on public.journal_comments;
create policy comments_update_own on public.journal_comments for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
drop policy if exists comments_delete_mj on public.journal_comments;
create policy comments_delete_mj on public.journal_comments for delete to authenticated
  using (exists (select 1 from public.journal_entries e where e.id = journal_comments.entry_id and public.scion_is_mj(e.table_id)));

-- 3. Réactions : une de chaque sorte par personne et par article lisible.
create table if not exists public.journal_reactions (
  entry_id uuid not null references public.journal_entries(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('⚡', '😂', '😱', '❤️')),
  created_at timestamptz not null default now(),
  primary key (entry_id, user_id, emoji)
);
alter table public.journal_reactions enable row level security;
revoke all on public.journal_reactions from anon, authenticated;
grant select, delete on public.journal_reactions to authenticated;
grant insert (entry_id, emoji) on public.journal_reactions to authenticated;
drop policy if exists journal_reactions_read on public.journal_reactions;
create policy journal_reactions_read on public.journal_reactions for select to authenticated
  using (exists (select 1 from public.journal_entries e where e.id = journal_reactions.entry_id));
drop policy if exists journal_reactions_add on public.journal_reactions;
create policy journal_reactions_add on public.journal_reactions for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.journal_entries e where e.id = journal_reactions.entry_id));
drop policy if exists journal_reactions_remove on public.journal_reactions;
create policy journal_reactions_remove on public.journal_reactions for delete to authenticated using (user_id = auth.uid());

-- 4. Brouillons : à leur auteur seul, sauf s'il demande une relecture au MJ.
create table if not exists public.journal_drafts (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  content jsonb not null check (jsonb_typeof(content) = 'object' and length(content::text) <= 200000),
  shared boolean not null default false,
  mj_note text check (length(mj_note) <= 5000),
  mj_note_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists journal_drafts_table on public.journal_drafts (table_id, updated_at desc);
alter table public.journal_drafts enable row level security;
revoke all on public.journal_drafts from anon, authenticated;
grant select, delete on public.journal_drafts to authenticated;
grant insert (table_id, content, shared), update (content, shared) on public.journal_drafts to authenticated;
drop policy if exists journal_drafts_read on public.journal_drafts;
create policy journal_drafts_read on public.journal_drafts for select to authenticated
  using (author_id = auth.uid() or (shared and public.scion_is_mj(table_id)));
drop policy if exists journal_drafts_add on public.journal_drafts;
create policy journal_drafts_add on public.journal_drafts for insert to authenticated
  with check (author_id = auth.uid() and public.scion_is_member(table_id));
drop policy if exists journal_drafts_change on public.journal_drafts;
create policy journal_drafts_change on public.journal_drafts for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
drop policy if exists journal_drafts_remove on public.journal_drafts;
create policy journal_drafts_remove on public.journal_drafts for delete to authenticated using (author_id = auth.uid());

create or replace function public.scion_draft_before() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.content is distinct from old.content then new.updated_at := clock_timestamp(); end if;
  return new;
end $$;
drop trigger if exists journal_draft_before on public.journal_drafts;
create trigger journal_draft_before before update on public.journal_drafts
  for each row execute function public.scion_draft_before();

-- Réponse du MJ : il n'écrit que sa note, jamais dans le texte du joueur.
create or replace function public.scion_draft_reply(draft uuid, note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update journal_drafts d set mj_note = nullif(trim(note), ''), mj_note_at = clock_timestamp()
    where d.id = draft and d.shared and scion_is_mj(d.table_id);
  if not found then
    raise exception 'Ce brouillon n''est plus partagé avec toi.' using errcode = '42501';
  end if;
end $$;

-- 5. Ce que le MJ révèle : seulement le texte choisi, jamais le Registre.
create table if not exists public.journal_reveals (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables(id) on delete cascade,
  kind text not null check (kind in ('pnj', 'lieu', 'quete')),
  -- Identifiant dans le Registre : révéler de nouveau met à jour au lieu de doubler.
  source text not null check (length(source) between 1 and 200),
  title text not null check (length(title) between 1 and 300),
  subtitle text not null default '' check (length(subtitle) <= 500),
  body text not null default '' check (length(body) <= 50000),
  image text,
  everyone boolean not null default true,
  revealed_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (table_id, kind, source)
);
-- Pour qui, quand ce n'est pas tout le monde. Lisible par le MJ seul.
create table if not exists public.journal_reveal_targets (
  reveal_id uuid not null references public.journal_reveals(id) on delete cascade,
  character_id uuid not null references public.characters(id) on delete cascade,
  primary key (reveal_id, character_id)
);

create or replace function public.scion_reveal_for_me(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from journal_reveal_targets t join characters c on c.id = t.character_id
    where t.reveal_id = rid and c.owner_id = auth.uid())
$$;
create or replace function public.scion_reveal_is_mine(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from journal_reveals r join tables t on t.id = r.table_id
    where r.id = rid and t.created_by = auth.uid())
$$;

alter table public.journal_reveals enable row level security;
alter table public.journal_reveal_targets enable row level security;
revoke all on public.journal_reveals, public.journal_reveal_targets from anon, authenticated;
grant select, delete on public.journal_reveals to authenticated;
grant select on public.journal_reveal_targets to authenticated;
drop policy if exists journal_reveals_read on public.journal_reveals;
create policy journal_reveals_read on public.journal_reveals for select to authenticated
  using (public.scion_is_mj(table_id) or (public.scion_is_member(table_id) and (everyone or public.scion_reveal_for_me(id))));
drop policy if exists journal_reveals_hide on public.journal_reveals;
create policy journal_reveals_hide on public.journal_reveals for delete to authenticated using (public.scion_is_mj(table_id));
drop policy if exists journal_reveal_targets_read on public.journal_reveal_targets;
create policy journal_reveal_targets_read on public.journal_reveal_targets for select to authenticated
  using (public.scion_reveal_is_mine(reveal_id));

-- Révéler, ou mettre à jour, en une fois. « chars » vide ou absent : tout le monde.
create or replace function public.scion_reveal(
  tid uuid, what text, src text, name text, role text default '', words text default '', picture text default null, chars uuid[] default null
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
  insert into journal_reveals (table_id, kind, source, title, subtitle, body, image, everyone)
    values (tid, what, src, name, coalesce(role, ''), coalesce(words, ''), picture, whole)
    on conflict (table_id, kind, source) do update set title = excluded.title, subtitle = excluded.subtitle,
      body = excluded.body, image = excluded.image, everyone = excluded.everyone, updated_at = clock_timestamp()
    returning id into made;
  delete from journal_reveal_targets t where t.reveal_id = made;
  if not whole then
    insert into journal_reveal_targets (reveal_id, character_id) select distinct made, c.id from unnest(chars) c(id);
  end if;
  return made;
end $$;

revoke all on function public.scion_entry_before(), public.scion_comment_before(), public.scion_draft_before(),
  public.scion_draft_reply(uuid, text), public.scion_reveal_for_me(uuid), public.scion_reveal_is_mine(uuid),
  public.scion_reveal(uuid, text, text, text, text, text, text, uuid[]) from public, anon, authenticated;
grant execute on function public.scion_draft_reply(uuid, text), public.scion_reveal_for_me(uuid), public.scion_reveal_is_mine(uuid),
  public.scion_reveal(uuid, text, text, text, text, text, text, uuid[]) to authenticated;

-- 6. Images privées du Journal : journal/<table>/<auteur>/… Elles s'ouvrent pour qui peut lire
--    l'article, le brouillon ou la révélation qui les montre. La vignette (-p.jpg) suit l'image.
drop policy if exists scion_images_journal_read on storage.objects;
create policy scion_images_journal_read on storage.objects for select to authenticated using (
  bucket_id = 'scion-images' and split_part(objects.name, '/', 1) = 'journal' and (
    split_part(objects.name, '/', 3) = auth.uid()::text
    or exists (select 1 from public.journal_entries e where e.table_id::text = split_part(objects.name, '/', 2)
      and e.images::jsonb @> jsonb_build_array(jsonb_build_object('url', regexp_replace(objects.name, '-p\.jpg$', '.jpg'))))
    or exists (select 1 from public.journal_drafts d where d.table_id::text = split_part(objects.name, '/', 2)
      and d.content->'images' @> jsonb_build_array(jsonb_build_object('url', regexp_replace(objects.name, '-p\.jpg$', '.jpg'))))
    or exists (select 1 from public.journal_reveals r where r.table_id::text = split_part(objects.name, '/', 2)
      and r.image = regexp_replace(objects.name, '-p\.jpg$', '.jpg'))));
drop policy if exists scion_images_journal_add on storage.objects;
create policy scion_images_journal_add on storage.objects for insert to authenticated with check (
  bucket_id = 'scion-images' and split_part(objects.name, '/', 1) = 'journal' and split_part(objects.name, '/', 3) = auth.uid()::text
  and exists (select 1 from public.table_members m where m.table_id::text = split_part(objects.name, '/', 2) and m.user_id = auth.uid()));
drop policy if exists scion_images_journal_remove on storage.objects;
create policy scion_images_journal_remove on storage.objects for delete to authenticated using (
  bucket_id = 'scion-images' and split_part(objects.name, '/', 1) = 'journal' and (
    split_part(objects.name, '/', 3) = auth.uid()::text
    or exists (select 1 from public.tables t where t.id::text = split_part(objects.name, '/', 2) and t.created_by = auth.uid())));

-- 7. Diffusion en direct (elle suit les mêmes règles de lecture).
do $$
declare one text;
begin
  foreach one in array array['journal_entries', 'journal_comments', 'journal_reactions', 'journal_drafts', 'journal_reveals'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = one) then
      execute format('alter publication supabase_realtime add table public.%I', one);
    end if;
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';
