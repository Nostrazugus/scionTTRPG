-- Scion v2 · 28/12 : personnages des joueurs déjà partis. APERÇU SEULEMENT : ce script ne change rien.
-- À lancer avant 2026-12-28-joueurs-partis.sql, pour voir quels personnages vont passer au MJ.
select t.name as "Table",
  coalesce(nullif(c.data->>'personnage', ''), c.name) as "Personnage",
  coalesce(nullif(trim(c.data->>'joueur'), ''), '(non indiqué)') as "Joueur parti",
  coalesce(mj.display_name, '?') as "MJ qui le reçoit",
  case when exists (
      select 1 from public.character_tables o
      join public.tables ot on ot.id = o.table_id
      where o.character_id = c.id and o.table_id <> ct.table_id
        and (ot.created_by = c.owner_id or exists (select 1 from public.table_members m where m.table_id = o.table_id and m.user_id = c.owner_id)))
    then 'une copie pour le MJ, le joueur garde le sien à son autre table'
    else 'passe au MJ' end as "Ce qui va se passer"
from public.character_tables ct
join public.characters c on c.id = ct.character_id
join public.tables t on t.id = ct.table_id
left join public.table_members mj on mj.table_id = t.id and mj.user_id = t.created_by
where t.created_by <> c.owner_id
  and not exists (select 1 from public.table_members m where m.table_id = ct.table_id and m.user_id = c.owner_id)
order by 1, 2;
