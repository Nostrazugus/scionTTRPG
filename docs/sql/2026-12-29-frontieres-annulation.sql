-- Annule 2026-12-29-frontieres.sql : les frontières montrées dans le Journal et celles des suggestions sont effacées.
-- Celles que le MJ a dessinées restent dans son Registre. Lieux, places et articles ne changent pas.
begin;
drop function if exists public.scion_reveal(uuid, text, text, text, text, text, text, uuid[], double precision, double precision, text);
create or replace function public.scion_reveal(
  tid uuid, what text, src text, name text, role text default '', words text default '', picture text default null, chars uuid[] default null,
  at_lat double precision default null, at_lng double precision default null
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
  insert into journal_reveals (table_id, kind, source, title, subtitle, body, image, everyone, lat, lng)
    values (tid, what, src, name, coalesce(role, ''), coalesce(words, ''), picture, whole, at_lat, at_lng)
    on conflict (table_id, kind, source) do update set title = excluded.title, subtitle = excluded.subtitle,
      body = excluded.body, image = excluded.image, everyone = excluded.everyone, lat = excluded.lat, lng = excluded.lng, updated_at = clock_timestamp()
    returning id into made;
  delete from journal_reveal_targets t where t.reveal_id = made;
  if not whole then
    insert into journal_reveal_targets (reveal_id, character_id) select distinct made, c.id from unnest(chars) c(id);
  end if;
  if what = 'lieu' then perform scion_settle_suggestions(tid, src); end if;
  return made;
end $$;
revoke all on function public.scion_reveal(uuid, text, text, text, text, text, text, uuid[], double precision, double precision) from public, anon, authenticated;
grant execute on function public.scion_reveal(uuid, text, text, text, text, text, text, uuid[], double precision, double precision) to authenticated;
alter table public.journal_reveals drop constraint if exists journal_reveals_border_check;
alter table public.journal_reveals drop column if exists border;
alter table public.journal_suggestions drop constraint if exists journal_suggestions_border_check;
alter table public.journal_suggestions drop column if exists border;
commit;
notify pgrst, 'reload schema';
