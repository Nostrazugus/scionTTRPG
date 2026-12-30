-- =====================================================================
-- Scion · État des adversaires montré aux joueurs
-- À coller dans Supabase → SQL Editor → Run, en une fois.
-- Tout passe ou rien ne passe (transaction). Il ne change qu'une chose : la copie de la piste envoyée aux joueurs
-- contient aussi le mot que le MJ montre (« Blessé »). Aucune table n'est créée ; fiches, registres et jets
-- ne sont pas modifiés. Il peut être relancé sans risque.
-- Prérequis : 2026-12-22-initiative.sql
-- =====================================================================
begin;

-- Copie pour les joueurs : un PNJ dont le nom n'est pas montré devient « PNJ ». Son état (« state ») n'y est que si le MJ
-- le montre. Tout autre champ, comme des cases ou un nom de blessure, reste chez le MJ.
create or replace function public.scion_initiative_publish() returns trigger
language plpgsql security definer set search_path = public as $$
declare seen jsonb;
begin
  if new.track is not null then
    select coalesce(jsonb_agg(jsonb_build_object('id', f->'id', 'side', f->'side', 'shown', f->'shown',
      'name', case when f->>'side' = 'pj' or f->'shown' = 'true'::jsonb then f->'name' else '"PNJ"'::jsonb end)
      || case when f->>'side' = 'pnj' and jsonb_typeof(f->'state') = 'string' and f->>'state' <> ''
        then jsonb_build_object('state', left(f->>'state', 40)) else '{}'::jsonb end order by n), '[]'::jsonb)
      into seen from jsonb_array_elements(new.track->'fighters') with ordinality as x(f, n);
    seen := jsonb_build_object('round', new.track->'round', 'current', new.track->'current', 'slots', new.track->'slots', 'fighters', seen);
  end if;
  insert into initiative_players (table_id, track, updated_at) values (new.table_id, seen, new.updated_at)
    on conflict (table_id) do update set track = excluded.track, updated_at = excluded.updated_at;
  return null;
end $$;
revoke all on function public.scion_initiative_publish() from public, anon, authenticated;

commit;
