import type { CharacterRow } from '#lib/fiche/types.ts';
import type { TableCharacter } from '#lib/supabase/tables.ts';

/** Un personnage en bref : de quoi voir s'il a changé, sans relire sa fiche. */
export interface Mark extends Pick<CharacterRow, 'id' | 'owner_id' | 'updated_at' | 'status'> {
	/** Visible à cette table. */
	visible: boolean;
}
const same = (c: TableCharacter, m: Mark) => c.owner_id === m.owner_id && c.updated_at === m.updated_at && (c.status ?? 'actif') === (m.status ?? 'actif') && c.linkVisible === m.visible;

/** Les nouveaux venus, et ceux qui ont changé : leur fiche est à relire. */
export const stale = (known: TableCharacter[], marks: Mark[]) => marks.filter((m) => !known.some((c) => c.id === m.id && same(c, m))).map((m) => m.id);

/** La liste à jour : `read` remplace les anciennes fiches, et les personnages partis s'en vont. */
export const merged = (known: TableCharacter[], marks: Mark[], read: TableCharacter[]) =>
	[...known.filter((c) => marks.some((m) => m.id === c.id) && !read.some((r) => r.id === c.id)), ...read].sort((a, b) => a.created_at.localeCompare(b.created_at));
