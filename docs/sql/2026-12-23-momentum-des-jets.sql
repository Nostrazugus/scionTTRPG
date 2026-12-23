-- =====================================================================
-- Scion · Appliquer le Momentum d'un jet en un clic (MJ seul)
-- À coller dans Supabase → SQL Editor → Run, en une fois.
-- Tout passe ou rien ne passe (transaction). Il ajoute une colonne aux jets de dés et une fonction :
-- fiches, tables, Codex et Journal ne sont pas modifiés. Il peut être relancé sans risque.
-- Prérequis : 2026-12-22-jets-de-des.sql.
-- Annulation : 2026-12-23-momentum-des-jets-annulation.sql
-- =====================================================================
begin;

-- Les jets déjà lancés comptent comme traités : le MJ a pu les reporter à la main.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'table_rolls' and column_name = 'momentum_applied') then
    alter table public.table_rolls add column momentum_applied boolean not null default false;
    update public.table_rolls set momentum_applied = true;
  end if;
end $$;

-- Le jet est marqué et la réserve changée ensemble : deux écrans ouverts ne comptent pas deux fois.
-- Renvoie la nouvelle réserve, ou rien si le jet était déjà traité.
create or replace function public.scion_apply_momentum(roll uuid, delta integer) returns integer
language plpgsql security definer set search_path = public as $$
declare
  t uuid;
  done boolean;
  result integer;
begin
  select table_id, momentum_applied into t, done from table_rolls where id = roll for update;
  if t is null or not coalesce(scion_is_mj(t), false) then
    raise exception 'Seul le MJ de la table applique le Momentum.' using errcode = '42501';
  end if;
  if done then return null; end if;
  if delta is null or abs(delta) > 50 then
    raise exception 'Valeur de Momentum refusée.' using errcode = '22023';
  end if;
  update table_rolls set momentum_applied = true where id = roll;
  update tables set momentum = greatest(0, momentum + delta) where id = t returning momentum into result;
  return result;
end $$;
revoke all on function public.scion_apply_momentum(uuid, integer) from public, anon;
grant execute on function public.scion_apply_momentum(uuid, integer) to authenticated;

commit;
