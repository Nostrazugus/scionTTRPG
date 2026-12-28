-- Scion v2 · 28/12 : « Passer MJ » fonctionne.
-- L'ancien script du Registre (registres_mj.sql) interdisait tout changement de MJ. Désormais le MJ d'une table,
-- et lui seul, peut passer son rôle, et seulement à un joueur de cette table.
-- À coller dans Supabase → SQL Editor → Run. Peut être relancé sans risque.
-- Annulation : 2026-12-28-passer-mj-annulation.sql
begin;

create or replace function public.empeche_changement_createur() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is distinct from old.created_by then
    if auth.uid() is distinct from old.created_by then
      raise exception 'Seul le MJ de la table peut passer son rôle.' using errcode = '42501';
    end if;
    if not exists (select 1 from table_members m where m.table_id = old.id and m.user_id = new.created_by) then
      raise exception 'Le nouveau MJ doit être un joueur de la table.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.empeche_changement_createur() from public, anon, authenticated;

drop trigger if exists tables_createur_fige on public.tables;
create trigger tables_createur_fige before update of created_by on public.tables
  for each row execute function public.empeche_changement_createur();

commit;
