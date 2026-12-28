-- Scion v2 · 28/12 : les personnages d'un joueur parti deviennent ceux du MJ.
-- À coller dans Supabase → SQL Editor → Run, en une fois, AVANT de fusionner la mise à jour du site.
-- Tout passe ou rien ne passe (transaction). Peut être relancé sans risque.
-- Aperçu des personnages concernés : 2026-12-28-joueurs-partis-apercu.sql
-- Annulation : 2026-12-28-joueurs-partis-annulation.sql
begin;

-- 1. Se souvenir de qui l'a joué.
alter table public.characters add column if not exists former_owner uuid;
alter table public.characters add column if not exists former_player text;

-- 2. Interne : le personnage quitte cette table, où une copie à `keeper` le remplace.
create or replace function public.scion_split_character(cid uuid, tid uuid, keeper uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare made uuid := gen_random_uuid(); seen boolean; home uuid; home_seen boolean;
begin
  select visible into seen from character_tables where character_id = cid and table_id = tid;
  if not found then return null; end if;
  -- Le lien de la copie avec sa table est créé par scion_sync_origin_link.
  insert into characters (id, table_id, owner_id, name, visible, status, data, created_at, updated_at, former_owner, former_player)
    select made, tid, keeper, name, seen, status, data, created_at, updated_at, former_owner, former_player from characters where id = cid;
  delete from character_tables where character_id = cid and table_id = tid;
  -- C'était sa table d'origine : une autre la remplace, de préférence une où son joueur est encore.
  if exists (select 1 from characters where id = cid and table_id = tid) then
    select ct.table_id, ct.visible into home, home_seen from character_tables ct join characters c on c.id = ct.character_id
      where ct.character_id = cid
      order by exists (select 1 from table_members m where m.table_id = ct.table_id and m.user_id = c.owner_id) desc, ct.created_at limit 1;
    update characters set table_id = home, visible = coalesce(home_seen, false) where id = cid;
  end if;
  -- Ce que le MJ a noté, envoyé ou révélé à cette table suit la copie.
  update registres_mj set data = replace(data::text, cid::text, made::text)::jsonb, rev = rev + 1, updated_at = now()
    where table_id = tid and position(cid::text in data::text) > 0;
  update character_sends set character_id = made where character_id = cid and table_id = tid;
  insert into journal_reveal_targets (reveal_id, character_id)
    select g.reveal_id, made from journal_reveal_targets g join journal_reveals r on r.id = g.reveal_id
    where g.character_id = cid and r.table_id = tid;
  return made;
end $$;

-- 3. Interne : le joueur n'est plus à cette table, son personnage passe au MJ.
create or replace function public.scion_hand_over(cid uuid, tid uuid, player text) returns void
language plpgsql security definer set search_path = public as $$
declare owner uuid; mj uuid; target uuid := cid;
begin
  select owner_id into owner from characters where id = cid for update;
  select created_by into mj from tables where id = tid;
  -- Table supprimée, personnage du MJ, ou joueur toujours là : rien à faire.
  if owner is null or mj is null or owner = mj
    or exists (select 1 from table_members where table_id = tid and user_id = owner) then return; end if;
  -- Il le joue encore à une autre table : il le garde là-bas, le MJ reçoit une copie.
  if exists (
    select 1 from character_tables o join tables t on t.id = o.table_id
    where o.character_id = cid and o.table_id <> tid
      and (t.created_by = owner or exists (select 1 from table_members m where m.table_id = o.table_id and m.user_id = owner))) then
    target := scion_split_character(cid, tid, mj);
  end if;
  update characters set owner_id = mj, table_id = tid, visible = false,
    status = case when status = 'actif' then 'retrait' else status end,
    former_player = case when former_owner is null then nullif(trim(player), '') else former_player end,
    former_owner = coalesce(former_owner, owner)
    where id = target;
  update character_tables set visible = false where character_id = target;
end $$;

-- 4. Au départ d'un joueur, qu'il parte seul ou que le MJ le retire.
create or replace function public.scion_characters_to_mj() returns trigger
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  for cid in select c.id from character_tables ct join characters c on c.id = ct.character_id
    where ct.table_id = old.table_id and c.owner_id = old.user_id
  loop
    perform scion_hand_over(cid, old.table_id, old.display_name);
  end loop;
  return old;
end $$;
drop trigger if exists scion_hide_on_leave on public.table_members;
drop function if exists public.scion_hide_on_leave();
drop trigger if exists scion_characters_to_mj on public.table_members;
create trigger scion_characters_to_mj after delete on public.table_members
  for each row execute function public.scion_characters_to_mj();

-- 5. « Confier à un joueur » : le MJ donne un de ses personnages à un membre de sa table.
create or replace function public.scion_give_character(cid uuid, tid uuid, heir uuid) returns void
language plpgsql security definer set search_path = public as $$
declare elsewhere uuid; was text; heir_name text;
begin
  if not scion_is_mj(tid) or not scion_owns_character(cid)
    or not exists (select 1 from character_tables where character_id = cid and table_id = tid) then
    raise exception 'Seul le MJ peut confier un de ses personnages.' using errcode = '42501';
  end if;
  select display_name into heir_name from table_members where table_id = tid and user_id = heir;
  if not found or heir = auth.uid() then
    raise exception 'Ce joueur n''est pas à cette table.' using errcode = '23503';
  end if;
  select status into was from characters where id = cid for update;
  -- Aux tables où ce joueur n'est pas, le personnage reste au MJ, en copie.
  for elsewhere in select ct.table_id from character_tables ct where ct.character_id = cid and ct.table_id <> tid
    and not exists (select 1 from table_members m where m.table_id = ct.table_id and m.user_id = heir)
  loop
    perform scion_split_character(cid, elsewhere, auth.uid());
  end loop;
  update characters set owner_id = heir, former_owner = null, former_player = null,
    data = case when nullif(trim(heir_name), '') is null then data else coalesce(data, '{}') || jsonb_build_object('joueur', heir_name) end,
    updated_at = clock_timestamp()
    where id = cid;
  -- Mis de côté au départ de son joueur, il revient en jeu. Un PNJ ou un mort le reste.
  if was = 'retrait' then
    update characters set status = 'actif' where id = cid;
    update characters set visible = true where id = cid and table_id = tid;
    update character_tables set visible = true where character_id = cid and table_id = tid;
  end if;
end $$;

-- 6. Une copie montre le portrait de l'original : le fichier reste lisible, et n'est pas supprimé tant qu'elle s'en sert.
create or replace function public.scion_portrait_borrowed(path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from characters c
    where c.data->>'portrait' = regexp_replace(path, '-p\.jpg$', '.jpg') and c.id::text <> split_part(path, '/', 2))
$$;

drop policy if exists scion_images_read_copy on storage.objects;
create policy scion_images_read_copy on storage.objects for select to authenticated using (
  bucket_id = 'scion-images' and split_part(objects.name, '/', 1) = 'personnages' and exists (
    -- Les règles des fiches s'appliquent.
    select 1 from public.characters c where c.data->>'portrait' = regexp_replace(objects.name, '-p\.jpg$', '.jpg')));

drop policy if exists scion_images_remove on storage.objects;
create policy scion_images_remove on storage.objects for delete to authenticated using (
  bucket_id = 'scion-images' and (
    (split_part(objects.name, '/', 1) = 'registre' and exists (
      select 1 from public.tables t where t.id::text = split_part(objects.name, '/', 2) and t.created_by = auth.uid()))
    or (split_part(objects.name, '/', 1) = 'personnages' and not public.scion_portrait_borrowed(objects.name) and exists (
      select 1 from public.characters c where c.id::text = split_part(objects.name, '/', 2) and c.owner_id = auth.uid()))));

revoke all on function public.scion_split_character(uuid, uuid, uuid), public.scion_hand_over(uuid, uuid, text),
  public.scion_characters_to_mj(), public.scion_give_character(uuid, uuid, uuid), public.scion_portrait_borrowed(text) from public, anon, authenticated;
grant execute on function public.scion_give_character(uuid, uuid, uuid), public.scion_portrait_borrowed(text) to authenticated;

-- 7. Les joueurs déjà partis.
do $$
declare r record;
begin
  for r in select ct.character_id, ct.table_id, c.data->>'joueur' as player
    from character_tables ct join characters c on c.id = ct.character_id join tables t on t.id = ct.table_id
    where t.created_by <> c.owner_id
      and not exists (select 1 from table_members m where m.table_id = ct.table_id and m.user_id = c.owner_id)
    order by ct.created_at
  loop
    perform scion_hand_over(r.character_id, r.table_id, r.player);
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';
