-- =====================================================================
-- Scion · Blessures envoyées par le MJ aux personnages
-- À coller dans Supabase → SQL Editor → Run, en une fois.
-- Tout passe ou rien ne passe (transaction). Il élargit seulement ce que le tableau character_sends accepte :
-- les envois déjà faits, les fiches et les règles d'accès ne changent pas. Il peut être relancé sans risque.
-- Prérequis : 2026-12-22-envois-mj.sql
-- Annulation : 2026-12-28-blessures-annulation.sql
-- =====================================================================
begin;

-- Une Condition a un nom ; de l'XP, un nombre entier de 1 à 999 ; une blessure, un des quatre niveaux.
alter table public.character_sends drop constraint if exists character_sends_content_check;
alter table public.character_sends add constraint character_sends_content_check check (
  coalesce(jsonb_typeof(content) = 'object' and length(content::text) <= 10000 and case content->>'kind'
    when 'condition' then length(content->>'name') between 1 and 120
      and jsonb_typeof(content->'effet') = 'string' and jsonb_typeof(content->'resolution') = 'string'
    when 'xp' then jsonb_typeof(content->'amount') = 'number' and content->>'amount' ~ '^[1-9][0-9]{0,2}$'
      and length(content->>'label') <= 120
    when 'blessure' then content->>'sante' in ('Contusion', 'Meurtri', 'Mutilé', 'Hors-Jeu')
      and jsonb_typeof(content->'name') = 'string' and length(content->>'name') <= 120
      and jsonb_typeof(content->'from') = 'string' and length(content->>'from') <= 120
    else false end, false));

commit;
