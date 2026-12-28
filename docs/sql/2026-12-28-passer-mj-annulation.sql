-- Annule 2026-12-28-passer-mj.sql : plus personne ne peut changer le MJ d'une table. Les changements déjà faits restent.
create or replace function public.empeche_changement_createur() returns trigger language plpgsql security invoker as $$
begin
  if new.created_by is distinct from old.created_by then
    raise exception 'Le créateur d''une table ne peut pas être changé.';
  end if;
  return new;
end $$;
