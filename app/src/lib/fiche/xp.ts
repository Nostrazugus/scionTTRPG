import type { ScionData } from '#lib/data/scion-data.ts';
import { localDay } from '../time.ts';
import { stateOf, take } from './effects.ts';
import { setApproche } from './rules.ts';
import { APPROCHES, ATTR_NAMES, COMPETENCES, newId, type Dot, type Effect, type Sheet, type XpExpense, type XpGain } from './sheet.ts';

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
	if (!line.deja) d.xpDepensee += line.cout;
}
/** Achète un point ; rend le message à montrer, ou rien si le trait est déjà au maximum. */
export function raise(d: Sheet, trait: Raised, cost: number, pourquoi = ''): string {
	const i = freeDot(d, trait);
	if (i < 0) return '';
	const { dots, name } = dotsOf(d, trait);
	const from = traitLevel(d, trait);
	dots[i] = BOUGHT;
	spend(d, { nature: trait.kind === 'attr' ? 'Attribut' : 'Compétence', detail: `${name}, de ${from} à ${from + 1}`, cout: cost, trait, ...(pourquoi && { pourquoi }) });
	return `${name} passe à ${from + 1}. ${cost} XP dépensés, il en reste ${xpLeft(d)}.`;
}
export function changeApproche(d: Sheet, key: string, cost: number, pourquoi = '') {
	const approche = { de: d.approche, vers: key };
	setApproche(d, key);
	spend(d, { nature: 'Approche Favorite', detail: APPROCHES.find((a) => a.key === key)?.name ?? key, cout: cost, approche, ...(pourquoi && { pourquoi }) });
}
const laterThan = (d: Sheet, line: XpExpense) => d.xpDepenses.slice(d.xpDepenses.findIndex((x) => x.id === line.id) + 1);
const effects = (lines: XpExpense[]) => lines.flatMap((x) => (x.effet ? [x.effet] : []));
/** Efface des lignes et rend leur XP, sans toucher à ce qu'elles ont acheté. */
function release(d: Sheet, lines: XpExpense[]) {
	d.xpDepenses = d.xpDepenses.filter((x) => !lines.some((l) => l.id === x.id));
	d.xpDepensee = Math.max(0, d.xpDepensee - priceOf(lines));
}
const priceOf = (lines: XpExpense[]) => lines.reduce((n, x) => n + (x.deja ? 0 : x.cout), 0);
/** Efface une dépense et rend son XP ; ce qu'elle avait acheté repart avec elle, sauf `keep`. */
export function refund(d: Sheet, line: XpExpense, keep = false) {
	const after = laterThan(d, line);
	release(d, [line]);
	if (keep) return;
	if (line.effet) return take(d, line.effet, effects(after));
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

/** Une réponse au bouton ✕. `said` : le début du message, « Supprimé » sinon. */
export interface Answer {
	label: string;
	act: () => void;
	said?: string;
}
/** Reprendre une dépense : on demande si l'achat a été retouché depuis, on prévient s'il est introuvable. */
export function refundAnswers(d: Sheet, line: XpExpense): Answer[] {
	const only = { label: 'Rendre l’XP seulement', said: 'XP rendue', act: () => refund(d, line, true) };
	if (line.deja) return [{ label: 'Retirer ce détail', act: () => refund(d, line, true) }];
	const state = line.effet ? stateOf(d, line.effet, effects(laterThan(d, line))) : 'intact';
	if (state === 'absent') return [only];
	return state === 'retouche' ? [only, { label: 'Tout retirer', act: () => refund(d, line) }] : [{ label: 'Supprimer', act: () => refund(d, line) }];
}
/** Supprimer un élément de la fiche : s'il a été payé en XP, on propose de la rendre. */
export function removeAnswers(d: Sheet, is: (e: Effect) => boolean, act: () => void): Answer[] | undefined {
	const lines = d.xpDepenses.filter((x) => x.effet && is(x.effet));
	if (!lines.length) return undefined;
	return [
		{ label: 'Supprimer', act },
		{ label: `Supprimer et rendre ${priceOf(lines)} XP`, act: () => { release(d, lines); act(); } }
	];
}
