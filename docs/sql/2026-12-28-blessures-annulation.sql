-- =====================================================================
-- Annule 2026-12-28-blessures.sql : le MJ ne peut plus envoyer de blessure.
-- Les blessures envoyées sont effacées de l'historique des envois ; celles déjà cochées restent sur les fiches.
-- =====================================================================
begin;

delete from public.character_sends where content->>'kind' = 'blessure';
alter table public.character_sends drop constraint if exists character_sends_content_check;
alter table public.character_sends add constraint character_sends_content_check check (
  coalesce(jsonb_typeof(content) = 'object' and length(content::text) <= 10000 and case content->>'kind'
    when 'condition' then length(content->>'name') between 1 and 120
      and jsonb_typeof(content->'effet') = 'string' and jsonb_typeof(content->'resolution') = 'string'
    when 'xp' then jsonb_typeof(content->'amount') = 'number' and content->>'amount' ~ '^[1-9][0-9]{0,2}$'
      and length(content->>'label') <= 120
    else false end, false));

commit;
