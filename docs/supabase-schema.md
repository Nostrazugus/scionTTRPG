# Schéma Supabase (déduit du code, à confirmer)

Ce document décrit ce que les pages actuelles lisent et écrivent dans Supabase.
Il est **déduit du code** : les règles d'accès (RLS) des tables autres que
`registres_mj` ne sont pas dans le dépôt. Pour les confirmer, exporter le schéma
depuis le tableau de bord Supabase (Database → Schema, ou `supabase db dump --schema public`)
et le ranger dans `docs/sql/`.

## Tables

| Table | Colonnes utilisées | Qui écrit | Pages |
|---|---|---|---|
| `tables` | `id`, `code` (unique), `name`, `created_by` | le créateur (MJ) | index, journal, mj, fiche |
| `table_members` | `table_id`, `user_id` (unique ensemble), `display_name` | chaque joueur pour lui-même | index, journal, mj, fiche |
| `characters` | `id`, `table_id`, `owner_id`, `name`, `visible`, `data` (jsonb, toute la fiche), `created_at`, `updated_at` | le propriétaire | index, fiche, mj |
| `journal_entries` | `id`, `table_id`, `author_id`, `title`, `body`, `session_number`, `signed_as`, `images` (jsonb), `created_at`, `updated_at` | l'auteur | journal, mj |
| `journal_comments` | `id`, `entry_id`, `author_id`, `body`, `created_at` | l'auteur | journal |
| `journal_entries` (v2), `journal_reactions`, `journal_drafts`, `journal_reveals`, `journal_reveal_targets` | genres, textes cachés, réactions, brouillons, révélations | selon les règles du script | v2 ; voir [`sql/2026-12-22-journal.sql`](sql/2026-12-22-journal.sql) |
| `characters` (v2) | `former_owner`, `former_player` : joueur parti dont le MJ a repris le personnage ; au départ d'un joueur, `scion_characters_to_mj` donne ses personnages au MJ | la base | v2 ; voir [`sql/2026-12-28-joueurs-partis.sql`](sql/2026-12-28-joueurs-partis.sql) |
| `registres_mj` | `table_id` (clé), `data` (jsonb), `rev`, `updated_at` | le créateur de la table | mj |
| `registre_versions` | `table_id`, `kind`, `label`, `data` (copie du registre), `created_at` | le créateur de la table | v2 ; voir [`sql/2026-12-22-versions-images.sql`](sql/2026-12-22-versions-images.sql) |
| espace privé `scion-images` | `registre/<table>/…`, `personnages/<personnage>/…` | le MJ ; qui peut lire la fiche | v2, même script |

## Stockage

- Bucket public `journal-images` : images des articles du Journal (JPEG compressés à 1600 px).

## Connexion

- E-mail + mot de passe, et Google (OAuth). Le pseudo est aussi gardé dans `user_metadata.display_name`.
- Supabase → Authentication → URL Configuration → Redirect URLs doit inclure `https://nostrazugus.github.io/scionTTRPG/` : la connexion Google ramène toujours à l'accueil, qui rouvre la page quittée. Rien à changer côté Google.

## Règles d'accès connues

- `registres_mj` : voir [`sql/registres_mj.sql`](sql/registres_mj.sql) (copié depuis `mj.html`).
- Autres tables : à exporter. Le code suppose notamment qu'un joueur ne peut modifier
  que ses personnages, et qu'il ne voit ceux des autres que s'ils sont `visible`.

## Changement prévu par la migration

- `characters.rev` (entier) : numéro de version pour détecter qu'une fiche a été
  modifiée ailleurs, comme pour `registres_mj`. Ajouté à l'étape 4, avec ton accord.
