import { specsOf } from './effects.ts';
import { APPROCHES, ATTR_NAMES, COMPETENCES, type Sheet } from './sheet.ts';

/** Ce qu'on additionne pour former la réserve : une Compétence ou un Attribut. */
export interface Trait {
	kind: 'comp' | 'attr';
	key: string;
}
export interface Die {
	value: number;
	/** Dé gagné parce que le précédent atteignait le seuil de relance. */
	again: boolean;
	divine: boolean;
}
export interface Setup {
	pool: number;
	threshold: number;
	/** Un dé qui atteint cette valeur est relancé ; au-dessus de 10, jamais. */
	again: number;
	/** Dés Divins : ils remplacent autant de dés de la réserve. */
	divine: number;
	difficulty: number;
	enhancements: number;
	complications: number;
	/** Momentum dépensé : un dé de plus chacun. */
	momentum: number;
	/** Une Spécialité s'applique au jet : +1 en Consolation. Son Amélioration est déjà comptée dans `enhancements`. */
	specialty: boolean;
	/* Absents des jets plus anciens. */
	specialtyName?: string;
	/** Dés ajoutés par un pouvoir, déjà comptés dans `pool`, et leur origine. */
	bonus?: number;
	bonusFrom?: string;
	/** Exploit d'Échelle signalé par le joueur : sans effet sur le résultat. */
	scale?: boolean;
}
export interface Outcome {
	/** Dés qui sont des succès. */
	hits: number;
	/** Dés affichant 1. */
	ones: number;
	/** Succès aux dés plus Améliorations ; sans aucun succès, moins un par « 1 ». */
	total: number;
	state: 'success' | 'failure' | 'critical';
	/** Issue propre aux Dés Divins. */
	special: '' | 'catastrophique' | 'mortel';
	/** Succès restants une fois la Difficulté payée. */
	left: number;
	/** Momentum gagné en Consolation. */
	gain: number;
}

const LOW = new Set(['demi-dieu', 'dieu', 'alliance']);
/** Valeur à atteindre sur un dé, d'après le Rang. */
export const threshold = (rang: string | undefined) => (LOW.has(rang ?? '') ? 7 : 8);

/** Réglages possibles : en dessous de 5, les relances s'enchaîneraient presque sans fin. */
export const AGAIN = { min: 5, normal: 10, never: 11 };

export const traitValue = (d: Sheet, t: Trait) =>
	t.kind === 'attr' ? d.attr[t.key].filter(Boolean).length : d.comp[t.key].v.filter((v, i) => v || d.comp[t.key].cheminLocked[i]).length;
export const traitName = (t: Trait) => (t.kind === 'attr' ? ATTR_NAMES[t.key as keyof typeof ATTR_NAMES] : (COMPETENCES.find(([k]) => k === t.key)?.[1] ?? t.key));
export const TRAITS: Record<Trait['kind'], Trait[]> = {
	comp: COMPETENCES.map(([key]) => ({ kind: 'comp', key })),
	attr: APPROCHES.flatMap((a) => a.attrs.map((key): Trait => ({ kind: 'attr', key })))
};

const d10 = () => 1 + Math.floor(Math.random() * 10);
/** Lance la réserve ; chaque dé qui atteint `again` (10 d'ordinaire) ajoute un dé. Les `divine` premiers sont divins. */
export function rollDice(count: number, again = 10, divine = 0, die: () => number = d10): Die[] {
	const out: Die[] = [];
	for (let i = 0; i < count; i++) {
		let value = die();
		const holy = i < divine;
		out.push({ value, again: false, divine: holy });
		while (value >= again) out.push({ value: (value = die()), again: true, divine: holy });
	}
	return out;
}

export function outcome(dice: Die[], s: Setup): Outcome {
	const hits = dice.filter((x) => x.value >= s.threshold).length;
	const ones = dice.filter((x) => x.value === 1).length;
	const total = hits ? hits + s.enhancements : ones ? -ones : 0;
	const won = hits > 0 && total >= s.difficulty;
	const critical = !hits && ones > 0;
	// Un dé divin est jugé sur sa première face, pas sur ses relances.
	const holy = dice.filter((x) => x.divine && !x.again);
	const catastrophic = won && holy.some((x) => x.value >= s.threshold);
	const deadly = !won && holy.some((x) => x.value < s.threshold);
	return {
		hits, ones, total,
		state: won ? 'success' : critical ? 'critical' : 'failure',
		special: catastrophic ? 'catastrophique' : deadly ? 'mortel' : '',
		left: won ? total - s.difficulty : 0,
		gain: won ? 0 : 1 + (s.specialty ? 1 : 0) + (critical ? 2 : 0)
	};
}

/**
 * Ce que le jet d'un personnage change à la réserve commune : la Consolation, moins le Momentum dépensé.
 * Les jets du MJ, sans Compétence ni Attribut, n'y touchent pas.
 */
export const momentumDelta = (r: { label: string; dice: Die[]; setup: Setup }) => (r.label ? outcome(r.dice, r.setup).gain - r.setup.momentum : 0);

/** Spécialités écrites sur la fiche, avec leurs Compétences ; celles des Compétences du jet d'abord. */
export function specialtiesOf(d: Sheet, slots: (Trait | null)[]): { name: string; comps: string[] }[] {
	const used = (key: string) => slots.some((t) => t?.kind === 'comp' && t.key === key);
	const found = new Map<string, string[]>();
	for (const { key } of TRAITS.comp.toSorted((a, b) => Number(used(b.key)) - Number(used(a.key)))) {
		for (const name of specsOf(d.comp[key])) found.set(name, [...(found.get(name) ?? []), traitName({ kind: 'comp', key })]);
	}
	return [...found].map(([name, comps]) => ({ name, comps }));
}

/* Textes communs au lanceur et au fil des jets. */
export const VERDICTS: Record<Outcome['state'], string> = { success: 'Réussi', failure: 'Échoué', critical: 'Échec critique' };
export const SPECIALS = { catastrophique: ['Succès Catastrophique', 'Le résultat dépasse ce que tu espérais, à la façon de tes Sphères.'], mortel: ['Échec Mortel', 'En plus de l’échec, quelque chose lié à tes Sphères part en vrille.'] };
export const plural = (n: number, word: string) => `${n} ${word}${Math.abs(n) > 1 ? 's' : ''}`;
export const signed = (n: number) => String(n).replace('-', '−');
export const againText = (n: number) => (n >= AGAIN.never ? 'jamais' : n === 10 ? '10' : `${n}+`);
export const thresholds = (goal: number, again: number) => `succès sur ${goal === 10 ? '10' : `${goal}+`}, ${again >= AGAIN.never ? 'sans relance' : `relance sur ${againText(again)}`}`;

/** « Athlétisme + Force + 2 dés bonus (Relique) = 7 ». */
export const poolText = (label: string, s: Setup) =>
	label ? `${label}${s.bonus ? ` + ${plural(s.bonus, 'dé')} bonus` : ''}${s.bonus && s.bonusFrom ? ` (${s.bonusFrom})` : ''}${s.momentum ? ` + ${s.momentum} Momentum` : ''} = ${s.pool}` : plural(s.pool, 'dé');
