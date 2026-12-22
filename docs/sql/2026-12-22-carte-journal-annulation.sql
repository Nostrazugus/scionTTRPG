-- Annule 2026-12-22-carte-journal.sql. Articles et révélations restent ; les positions montrées aux
-- joueurs, les liens entre articles et lieux et les suggestions sont effacés.
begin;
drop function if exists public.scion_reveal(uuid, text, text, text, text, text, text, uuid[], double precision, double precision);
drop function if exists public.scion_suggestion_entry(uuid, uuid);
drop function if exists public.scion_suggestion_take(uuid, text);
drop function if exists public.scion_suggestion_refuse(uuid);
drop function if exists public.scion_settle_suggestions(uuid, text);
drop table if exists public.journal_suggestion_places, public.journal_suggestions, public.journal_entry_places;
alter table public.journal_reveals drop constraint if exists journal_reveals_place_check;
alter table public.journal_reveals drop column if exists lat, drop column if exists lng;

create or replace function public.scion_reveal(
  tid uuid, what text, src text, name text, role text default '', words text default '', picture text default null, chars uuid[] default null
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
  insert into journal_reveals (table_id, kind, source, title, subtitle, body, image, everyone)
    values (tid, what, src, name, coalesce(role, ''), coalesce(words, ''), picture, whole)
    on conflict (table_id, kind, source) do update set title = excluded.title, subtitle = excluded.subtitle,
      body = excluded.body, image = excluded.image, everyone = excluded.everyone, updated_at = clock_timestamp()
    returning id into made;
  delete from journal_reveal_targets t where t.reveal_id = made;
  if not whole then
    insert into journal_reveal_targets (reveal_id, character_id) select distinct made, c.id from unnest(chars) c(id);
  end if;
  return made;
end $$;
revoke all on function public.scion_reveal(uuid, text, text, text, text, text, text, uuid[]) from public, anon, authenticated;
grant execute on function public.scion_reveal(uuid, text, text, text, text, text, text, uuid[]) to authenticated;
commit;
notify pgrst, 'reload schema';
