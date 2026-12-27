import type { ScionData } from '#lib/data/scion-data.ts';
import { localDay } from '../time.ts';
import { setApproche } from './rules.ts';
import { APPROCHES, ATTR_NAMES, COMPETENCES, newId, type Dot, type Sheet, type XpExpense, type XpGain } from './sheet.ts';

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
/** XP gagnée sans ligne au tableau, de la même façon. */
export const undetailedGains = (d: Sheet) => Math.max(0, d.xpTotale - d.xpGains.reduce((n, x) => n + x.montant, 0));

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

/** `counted` : le joueur l'avait déjà mise dans son total, seule la ligne manque. */
export function gain(d: Sheet, label: string, montant: number, counted = false, date = new Date(), id = newId('xp')) {
	d.xpGains.push({ id, date: localDay(date), label, montant });
	if (!counted) d.xpTotale += montant;
}
export function removeGain(d: Sheet, line: XpGain) {
	d.xpGains = d.xpGains.filter((x) => x.id !== line.id);
	d.xpTotale = Math.max(0, d.xpTotale - line.montant);
}

export function spend(d: Sheet, line: Omit<XpExpense, 'id' | 'date'>, date = new Date()) {
	d.xpDepenses.push({ id: newId('xp'), date: localDay(date), ...line });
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
	const approche = { de: d.approche, vers: key };
	setApproche(d, key);
	spend(d, { nature: 'Approche Favorite', detail: APPROCHES.find((a) => a.key === key)?.name ?? key, cout: cost, approche });
}
/** Efface une dépense et rend son XP ; le dernier point « XP » du trait, ou la nouvelle Approche, repart avec elle. */
export function refund(d: Sheet, line: XpExpense) {
	const after = d.xpDepenses.slice(d.xpDepenses.findIndex((x) => x.id === line.id) + 1);
	d.xpDepenses = d.xpDepenses.filter((x) => x.id !== line.id);
	d.xpDepensee = Math.max(0, d.xpDepensee - line.cout);
	if (line.approche) {
		const { de, vers } = line.approche;
		// Un autre achat a suivi : c'est lui qui rendra l'Approche d'avant.
		const next = after.find((x) => x.approche?.de === vers);
		if (next) next.approche!.de = de;
		// Sans Approche avant, redonner la même la retire.
		else if (d.approche === vers) setApproche(d, de || vers);
	}
	if (!line.trait) return;
	const { dots } = dotsOf(d, line.trait);
	// Un point mis de côté par un Chemin est le dernier de la Compétence.
	const aside = line.trait.kind === 'comp' ? d.comp[line.trait.key].reste : undefined;
	const hidden = aside?.lastIndexOf(BOUGHT) ?? -1;
	if (hidden >= 0) return void aside!.splice(hidden, 1);
	const last = dots.lastIndexOf(BOUGHT);
	if (last >= 0) dots[last] = 0;
}
