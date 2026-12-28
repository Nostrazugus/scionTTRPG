import type { Reveal, RevealKind } from '#lib/supabase/journal.ts';
import { flat, type Entities } from './registre.ts';

export type Revealable = 'pnj' | 'lieux' | 'quetes';
export const REVEAL_KIND: Record<Revealable, RevealKind> = { pnj: 'pnj', lieux: 'lieu', quetes: 'quete' };

/** Qui peut le lire dans le Journal : toute la table, ou les personnages encore là à qui c'est réservé. */
export const seenBy = <P extends { id: string }>(r: Pick<Reveal, 'everyone' | 'targets'> | undefined, pjs: P[]): 'tous' | P[] =>
	r?.everyone ? 'tous' : r ? pjs.filter((p) => r.targets.some((t) => t.character_id === p.id)) : [];

/** Un texte du registre que le MJ peut montrer ou non. */
export interface Part {
	id: string;
	label: string;
	text: string;
	/** Texte principal, sans intertitre. */
	main?: boolean;
}
export interface Revealed {
	name: string;
	/** Ligne sous le nom. */
	line: Part;
	parts: Part[];
}
/** Ce qui peut être révélé. Notes, secrets, pouvoirs et combat n'en font jamais partie. */
export function revealable<K extends Revealable>(kind: K, e: Entities[K], parent?: Pick<Entities['lieux'], 'nom' | 'cache'>): Revealed {
	const all = (name: string, line: [string, string], parts: [id: string, label: string, text: string][]): Revealed => ({
		name: flat(name),
		line: { id: 'ligne', label: line[0], text: flat(line[1]) },
		parts: parts.map(([id, label, text], i) => ({ id, label, text: flat(text), main: i === 0 })).filter((p) => p.text)
	});
	if (kind === 'pnj') {
		const p = e as Entities['pnj'];
		return all(p.nom, ['Rôle', p.role], [['description', 'Description', p.description], ['motivations', 'Motivations', p.motivations]]);
	}
	if (kind === 'lieux') {
		const l = e as Entities['lieux'];
		// Un lieu parent inconnu des PJ n'est jamais nommé.
		const inside = parent ? !parent.cache && parent.nom : l.zone;
		return all(l.nom, ['Type et lieu parent', [l.type, inside].filter(Boolean).join(' · ')], [['description', 'Description', l.description], ['ambiance', 'Ambiance', l.ambiance], ['mythique', 'Résonance mythique', l.mythique]]);
	}
	const q = e as Entities['quetes'];
	return all(q.titre, ['Type', q.type], [['resume', 'Résumé', q.resume], ['accroche', 'Accroche', q.accroche], ['recompenses', 'Récompenses', q.recompenses]]);
}
export const bodyOf = (parts: Part[]) => parts.map((p) => (p.main ? p.text : `## ${p.label}\n${p.text}`)).join('\n\n');

/** Cases cochées à l'ouverture : la ligne et le texte principal, ou ce qui est déjà révélé. */
export function ticked(r: Revealed, before?: Pick<Reveal, 'subtitle' | 'body'>): string[] {
	const on = (p: Part) => (!before ? !!p.main : p.main ? !!before.body && !before.body.startsWith('## ') : before.body.split('\n').includes(`## ${p.label}`));
	return [...(before ? before.subtitle : r.line.text) ? [r.line.id] : [], ...r.parts.filter(on).map((p) => p.id)];
}
