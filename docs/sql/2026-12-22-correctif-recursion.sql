-- Scion v2 · Correctif du 22/12 : « infinite recursion detected in policy for relation characters »
-- Les règles des personnages et celles des liens personnage-table se lisaient l'une l'autre.
-- Les vérifications passent maintenant par de petites fonctions qui ne relancent pas les règles.
begin;

create or replace function public.scion_owns_character(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from characters c where c.id = cid and c.owner_id = auth.uid())
$$;

create or replace function public.scion_is_member(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from table_members m where m.table_id = tid and m.user_id = auth.uid())
$$;

create or replace function public.scion_char_visible_to_me(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from character_tables ct
    join table_members m on m.table_id = ct.table_id and m.user_id = auth.uid()
    where ct.character_id = cid and ct.visible)
$$;

create or replace function public.scion_char_on_my_mj_table(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from characters c join tables t on t.id = c.table_id
    where c.id = cid and t.created_by = auth.uid())
  or exists (
    select 1 from character_tables ct join tables t on t.id = ct.table_id
    where ct.character_id = cid and t.created_by = auth.uid())
$$;

revoke all on function public.scion_owns_character(uuid), public.scion_is_member(uuid),
  public.scion_char_visible_to_me(uuid), public.scion_char_on_my_mj_table(uuid) from public, anon;
grant execute on function public.scion_owns_character(uuid), public.scion_is_member(uuid),
  public.scion_char_visible_to_me(uuid), public.scion_char_on_my_mj_table(uuid) to authenticated;

drop policy if exists ct_owner_all on public.character_tables;
create policy ct_owner_all on public.character_tables for all
  using (public.scion_owns_character(character_id))
  with check (public.scion_owns_character(character_id) and public.scion_is_member(table_id));

drop policy if exists characters_select_linked on public.characters;
create policy characters_select_linked on public.characters for select
  using (public.scion_char_visible_to_me(id));

drop policy if exists characters_select_mj on public.characters;
create policy characters_select_mj on public.characters for select
  using (public.scion_char_on_my_mj_table(id));

commit;
