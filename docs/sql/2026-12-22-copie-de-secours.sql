-- =====================================================================
-- Scion v2 · Copie de secours de la base, juste avant le remplacement de l'ancien site
-- À coller dans Supabase → SQL Editor → Run, en une fois.
-- Tout passe ou rien ne passe (transaction). Il ne modifie ni les fiches, ni les tables, ni le
-- Registre, ni le Journal : il les recopie dans un espace à part, « sauvegarde_bascule », que le
-- site ne peut pas lire. Le relancer remplace la copie précédente.
-- Non copiés : les comptes et les fichiers images eux-mêmes (leur liste l'est).
-- Effacer la copie, plus tard : drop schema sauvegarde_bascule cascade;
-- =====================================================================
begin;

drop schema if exists sauvegarde_bascule cascade;
create schema sauvegarde_bascule;
revoke all on schema sauvegarde_bascule from public, anon, authenticated;

do $$
declare one text;
begin
  for one in select tablename from pg_tables where schemaname = 'public' order by tablename loop
    execute format('create table sauvegarde_bascule.%I as table public.%I', one, one);
    execute format('alter table sauvegarde_bascule.%I enable row level security', one);
  end loop;
end $$;

create table sauvegarde_bascule.liste_des_images as
  select bucket_id, name from storage.objects;
alter table sauvegarde_bascule.liste_des_images enable row level security;

commit;

-- Résultat attendu : une ligne par tableau, avec autant de lignes dans la copie que dans l'original.
select t.tablename as tableau,
  (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', t.tablename), false, true, '')))[1]::text::int as original,
  (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from sauvegarde_bascule.%I', t.tablename), false, true, '')))[1]::text::int as copie
from pg_tables t where t.schemaname = 'public' order by t.tablename;
