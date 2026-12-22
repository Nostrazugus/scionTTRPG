import type { ScionData } from '#lib/data/scion-data.ts';
import { setApproche } from './rules.ts';
import { APPROCHES, ATTR_NAMES, COMPETENCES, newId, type Dot, type Sheet, type XpExpense } from './sheet.ts';

/** Dépenses d'XP : ce que coûte chaque amélioration, l'achat et son remboursement. */

export interface Price {
	nature: string;
	cost: number;
	text: string;
}
/** Barème du Codex (« 10 XP »). */
export const prices = (lists: ScionData['lists']): Price[] =>
	(lists.xp ?? [])
		.filter((r) => r.category === 'Dépense')
		.map((r) => ({ nature: String(r.nom), cost: parseInt(String(r.detail), 10) || 0, text: String(r.description ?? '') }));
export const costOf = (lists: ScionData['lists'], nature: string) => prices(lists).find((p) => p.nature === nature)?.cost ?? 0;

export const xpLeft = (d: Sheet) => d.xpTotale - d.xpDepensee;
/** XP dépensée sans ligne dans le tableau : saisie à la main, ou venue de l'ancienne fiche. */
export const undetailed = (d: Sheet) => Math.max(0, d.xpDepensee - d.xpDepenses.reduce((n, x) => n + x.cout, 0));

/** Un Attribut ou une Compétence, dont chaque achat pose un point « XP ». */
export type Raised = NonNullable<XpExpense['trait']>;
const BOUGHT: Dot = 3;
const dotsOf = (d: Sheet, t: Raised): { dots: Dot[]; locked: boolean[]; name: string } =>
	t.kind === 'attr'
		? { dots: d.attr[t.key], locked: [], name: ATTR_NAMES[t.key] }
		: { dots: d.comp[t.key].v, locked: d.comp[t.key].cheminLocked, name: COMPETENCES.find(([k]) => k === t.key)?.[1] ?? t.key };
const freeDot = (d: Sheet, t: Raised) => {
	const { dots, locked } = dotsOf(d, t);
	return dots.findIndex((v, i) => !v && !locked[i]);
};
export const canRaise = (d: Sheet, t: Raised) => freeDot(d, t) >= 0;
export const traitLevel = (d: Sheet, t: Raised) => {
	const { dots, locked } = dotsOf(d, t);
	return dots.filter((v, i) => v || locked[i]).length;
};

export function spend(d: Sheet, line: Omit<XpExpense, 'id' | 'date'>, date = new Date()) {
	d.xpDepenses.push({ id: newId('xp'), date: date.toISOString().slice(0, 10), ...line });
	d.xpDepensee += line.cout;
}
/** Achète un point ; rend le message à montrer, ou rien si le trait est déjà au maximum. */
export function raise(d: Sheet, trait: Raised, cost: number): string {
	const i = freeDot(d, trait);
	if (i < 0) return '';
	const { dots, name } = dotsOf(d, trait);
	const from = traitLevel(d, trait);
	dots[i] = BOUGHT;
	spend(d, { nature: trait.kind === 'attr' ? 'Attribut' : 'Compétence', detail: `${name}, de ${from} à ${from + 1}`, cout: cost, trait });
	return `${name} passe à ${from + 1}. ${cost} XP dépensés, il en reste ${xpLeft(d)}.`;
}
export function changeApproche(d: Sheet, key: string, cost: number) {
	setApproche(d, key);
	spend(d, { nature: 'Approche Favorite', detail: APPROCHES.find((a) => a.key === key)?.name ?? key, cout: cost });
}
/** Efface une dépense et rend son XP ; le dernier point « XP » du trait repart avec elle. */
export function refund(d: Sheet, line: XpExpense) {
	d.xpDepenses = d.xpDepenses.filter((x) => x.id !== line.id);
	d.xpDepensee = Math.max(0, d.xpDepensee - line.cout);
	if (!line.trait) return;
	const { dots } = dotsOf(d, line.trait);
	const last = dots.lastIndexOf(BOUGHT);
	if (last >= 0) dots[last] = 0;
}
