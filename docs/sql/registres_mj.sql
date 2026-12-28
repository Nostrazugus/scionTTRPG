-- Registre du MJ : une ligne par table de jeu, que seule la personne
-- qui a créé la table peut lire et modifier. Le script peut être relancé sans risque.
do $$
declare id_type text;
begin
  select format_type(a.atttypid, a.atttypmod) into id_type
    from pg_attribute a
   where a.attrelid = 'public.tables'::regclass and a.attname = 'id' and not a.attisdropped;
  execute format($f$
    create table if not exists public.registres_mj (
      table_id %s primary key references public.tables(id) on delete cascade,
      data jsonb not null default '{}'::jsonb,
      rev integer not null default 0,
      updated_at timestamptz not null default now()
    )$f$, id_type);
end $$;

alter table public.registres_mj enable row level security;

drop policy if exists "registre_mj_lecture" on public.registres_mj;
drop policy if exists "registre_mj_creation" on public.registres_mj;
drop policy if exists "registre_mj_modification" on public.registres_mj;
drop policy if exists "registre_mj_suppression" on public.registres_mj;

create policy "registre_mj_lecture" on public.registres_mj for select to authenticated
  using (exists (select 1 from public.tables t where t.id = registres_mj.table_id and t.created_by = auth.uid()));
create policy "registre_mj_creation" on public.registres_mj for insert to authenticated
  with check (exists (select 1 from public.tables t where t.id = registres_mj.table_id and t.created_by = auth.uid()));
create policy "registre_mj_modification" on public.registres_mj for update to authenticated
  using (exists (select 1 from public.tables t where t.id = registres_mj.table_id and t.created_by = auth.uid()))
  with check (exists (select 1 from public.tables t where t.id = registres_mj.table_id and t.created_by = auth.uid()));
create policy "registre_mj_suppression" on public.registres_mj for delete to authenticated
  using (exists (select 1 from public.tables t where t.id = registres_mj.table_id and t.created_by = auth.uid()));

grant select, insert, update, delete on public.registres_mj to authenticated;
-- Les visiteurs non connectés n'ont aucun droit sur le registre.
revoke all on public.registres_mj from anon;

-- Le créateur d'une table ne peut plus être changé : personne ne peut se l'attribuer
-- pour obtenir l'accès au registre. Remplacé par 2026-12-28-passer-mj.sql, à relancer après ce script :
-- le MJ peut passer son rôle à un joueur de sa table.
create or replace function public.empeche_changement_createur()
returns trigger language plpgsql as $$
begin
  if new.created_by is distinct from old.created_by then
    raise exception 'Le créateur d''une table ne peut pas être changé.';
  end if;
  return new;
end $$;
drop trigger if exists tables_createur_fige on public.tables;
create trigger tables_createur_fige before update of created_by on public.tables
  for each row execute function public.empeche_changement_createur();

notify pgrst, 'reload schema';
