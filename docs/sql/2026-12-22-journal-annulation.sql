-- Annule 2026-12-22-journal.sql. Les articles et les commentaires restent ; réactions, brouillons,
-- révélations, genres, dates de séance et épingle sont effacés.
-- Il s'arrête sans rien changer s'il reste des articles cachés ou « MJ seulement » : sans ce script,
-- toute la table pourrait les lire. Les révéler ou les supprimer d'abord.
-- Les images ajoutées depuis la v2 restent rangées, mais les joueurs ne peuvent plus les ouvrir.
begin;
do $$
begin
  if exists (select 1 from public.journal_entries where visibility <> 'tous') then
    raise exception 'Il reste des articles cachés ou « MJ seulement » : révèle-les ou supprime-les avant d''annuler.';
  end if;
end $$;
drop policy if exists scion_images_journal_read on storage.objects;
drop policy if exists scion_images_journal_add on storage.objects;
drop policy if exists scion_images_journal_remove on storage.objects;
drop table if exists public.journal_reveal_targets, public.journal_reveals, public.journal_drafts, public.journal_reactions;
drop function if exists public.scion_reveal(uuid, text, text, text, text, text, text, uuid[]);
drop function if exists public.scion_reveal_for_me(uuid);
drop function if exists public.scion_reveal_is_mine(uuid);
drop function if exists public.scion_draft_reply(uuid, text);
drop function if exists public.scion_draft_before();

drop trigger if exists journal_comment_before on public.journal_comments;
drop function if exists public.scion_comment_before();
drop policy if exists comments_update_own on public.journal_comments;
drop policy if exists comments_delete_mj on public.journal_comments;
alter table public.journal_comments drop column if exists parent_id, drop column if exists updated_at;
grant update on public.journal_comments to anon, authenticated;

drop trigger if exists journal_entry_before on public.journal_entries;
drop function if exists public.scion_entry_before();
drop policy if exists entries_delete_mj on public.journal_entries;
drop policy if exists entries_select_members on public.journal_entries;
create policy entries_select_members on public.journal_entries for select
  using (table_id in (select table_members.table_id from public.table_members where table_members.user_id = auth.uid()));
drop policy if exists entries_insert_members on public.journal_entries;
create policy entries_insert_members on public.journal_entries for insert
  with check (auth.uid() = author_id and table_id in (select table_members.table_id from public.table_members where table_members.user_id = auth.uid()));
drop policy if exists entries_update_own on public.journal_entries;
create policy entries_update_own on public.journal_entries for update using (auth.uid() = author_id) with check (auth.uid() = author_id);
alter table public.journal_entries drop column if exists kind, drop column if exists session_date,
  drop column if exists visibility, drop column if exists signed_character;
alter table public.tables drop column if exists pinned_entry;
do $$
declare one text;
begin
  foreach one in array array['journal_entries', 'journal_comments'] loop
    if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = one) then
      execute format('alter publication supabase_realtime drop table public.%I', one);
    end if;
  end loop;
end $$;
commit;
notify pgrst, 'reload schema';
