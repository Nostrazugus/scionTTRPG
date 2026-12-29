import { WOUNDS, type Wound } from './wounds.ts';
import type { RangTier } from './sections.ts';
import { APPROCHES, CHEMINS, COMPETENCES, newId, SANTE, type Condition, type Dot, type Forme, type GuideSkill, type HealthMark, type Sheet, type Vocation } from './sheet.ts';

/** Règles de calcul de fiche.html : elles modifient la fiche reçue, et rien d'autre. */

/** Points de Légende accessibles selon le Rang. */
export const LEGEND_MAX: Record<RangTier, number> = { '': 0, mortel: 0, heros: 4, 'demi-dieu': 8, dieu: 12, alliance: 12, sorcier: 12 };

export const nextDot = (v: Dot): Dot => ((v + 1) % 4) as Dot;

/** Cliquer sur le dernier point rempli le retire ; sinon on remplit jusqu'au point cliqué. */
export const levelAfterClick = (current: number, pos: number) => (pos === current ? pos - 1 : pos);

/** Un Rang plus bas ramène la Légende à son plafond ; les Titres écrits restent dans la fiche. */
export function setRang(d: Sheet, rang: RangTier) {
	d.rangTier = rang;
	d.legendTotal = Math.min(d.legendTotal, LEGEND_MAX[rang] ?? 0);
	d.legendSpent = Math.min(d.legendSpent, d.legendTotal);
}

/** Une seule Approche à la fois : deux points or dans chaque Attribut de sa ligne, repris si on en change. */
export function setApproche(d: Sheet, key: string) {
	const fill = (approche: string, value: Dot) => {
		for (const a of APPROCHES.find((x) => x.key === approche)?.attrs ?? []) d.attr[a].splice(0, 2, value, value);
	};
	fill(d.approche, 0);
	d.approche = d.approche === key ? '' : key;
	fill(d.approche, 1);
}

const COMP_FIELDS = ['comp1', 'comp2', 'comp3'] as const;
export type CompField = (typeof COMP_FIELDS)[number];
const PRIORITY_POINTS: Record<string, number> = { '1': 3, '2': 2, '3': 1 };

/** Chemins ouverts : les deux premiers, et ceux dont l'interrupteur est allumé. */
const openChemins = (d: Sheet) => CHEMINS.filter((c) => !c.onlyIf || d[c.onlyIf]);

/** Points que chaque Chemin ouvert donne à chaque Compétence (par son nom). */
export function cheminSources(d: Sheet): Map<string, { chemin: string; points: number }[]> {
	const sources = new Map<string, { chemin: string; points: number }[]>();
	for (const { key, title } of openChemins(d)) {
		const points = PRIORITY_POINTS[String(d.chemins[key].priorite)] ?? 0;
		for (const f of COMP_FIELDS) {
			const name = d.chemins[key][f];
			if (name) sources.set(name, [...(sources.get(name) ?? []), { chemin: shortChemin(title), points }]);
		}
	}
	return sources;
}
export const shortChemin = (title: string) => title.replace(/^Chemin (de |du |d')?/, '');
/** Les points de deux Chemins s'additionnent, sans dépasser cinq. */
export const cheminPoints = (sources: { points: number }[] = []) => Math.min(5, sources.reduce((n, s) => n + s.points, 0));

/**
 * Compétences choisies dans les Chemins : case cochée et 3, 2 ou 1 points verrouillés selon la priorité,
 * cumulés (Scion Origin p. 97). Les points du joueur se décalent juste après ; au-delà du cinquième, ils sont
 * gardés de côté et reviennent quand la place se libère. Un Chemin dont l'interrupteur est éteint ne compte pas.
 */
export function applyChemins(d: Sheet) {
	const sources = cheminSources(d);
	for (const [key, name] of COMPETENCES) {
		const c = d.comp[key];
		const before = c.cheminLocked.filter(Boolean).length;
		const now = cheminPoints(sources.get(name));
		if (now !== before) {
			const own = [...c.v.slice(before), ...(c.reste ?? [])].filter((v) => v > 0);
			c.v = Array.from({ length: 5 }, (_, i) => own[i - now] ?? 0);
			if (own.length > 5 - now) c.reste = own.slice(5 - now);
			else delete c.reste;
		}
		c.check = sources.has(name);
		c.cheminLocked = Array.from({ length: 5 }, (_, i) => i < now);
	}
}

/** Ce que « Recalculer » changerait à une fiche remplie avant le cumul : la fiche n'est pas touchée. */
export function cheminGaps(d: Sheet) {
	const next = { ...d, comp: JSON.parse(JSON.stringify(d.comp)) as Sheet['comp'] };
	applyChemins(next);
	const read = (c: Sheet['comp'][string]) => {
		const red = c.cheminLocked.filter(Boolean).length;
		return { red, total: red + c.v.filter((v, i) => v && !c.cheminLocked[i]).length, aside: c.reste?.length ?? 0 };
	};
	return COMPETENCES.flatMap(([key, name]) => {
		const before = read(d.comp[key]);
		const after = read(next.comp[key]);
		return before.red === after.red ? [] : [{ key, name, before, after }];
	});
}

/** Priorités prises deux fois parmi les trois Chemins du livre ; un quatrième en reprend forcément une. */
export function samePriority(d: Sheet): { priorite: string; chemins: string[] }[] {
	const first = openChemins(d).slice(0, 3);
	return ['1', '2', '3'].flatMap((priorite) => {
		const chemins = first.filter((c) => String(d.chemins[c.key].priorite) === priorite).map((c) => shortChemin(c.title));
		return chemins.length > 1 ? [{ priorite, chemins }] : [];
	});
}

/** Points « création » (or) posés par le joueur, y compris ceux gardés de côté. Le livre en donne cinq de libres. */
export const FREE_SKILL_DOTS = 5;
export const freeSkillDots = (d: Sheet) =>
	COMPETENCES.reduce((n, [key]) => {
		const c = d.comp[key];
		return n + [...c.v.filter((_, i) => !c.cheminLocked[i]), ...(c.reste ?? [])].filter((v) => v === 1).length;
	}, 0);

/** Une Compétence ne se prend pas deux fois sur un même Chemin, ni sur plus de deux Chemins. */
export function competenceTaken(d: Sheet, chemin: string, field: CompField, name: string): boolean {
	const own = d.chemins[chemin];
	if (COMP_FIELDS.some((f) => f !== field && own[f] === name)) return true;
	const users = openChemins(d).filter(({ key }) => COMP_FIELDS.some((f) => d.chemins[key][f] === name));
	return users.length >= 2 && !users.some((c) => c.key === chemin);
}

/**
 * Emplacements de Talents ouverts : un par niveau de Vocation, un de moins par Talent Immortel (il en coûte deux).
 * Un emplacement fermé garde son Talent dans la fiche : il revient si le niveau remonte.
 */
export function openTalentSlots(v: Vocation, isImmortal: (name: string) => boolean): number[] {
	const slots = Array.from({ length: Math.min(v.level || 0, 5) }, (_, i) => i);
	const immortal = slots.filter((i) => isImmortal(v.talents[i]));
	const count = Math.max(0, slots.length - immortal.length);
	const open = new Set(immortal);
	for (const i of slots) if (open.size < count) open.add(i);
	return [...open].sort((a, b) => a - b);
}

/** L'Apothéose se joue entre 4 et 9 de Légende. */
export const apotheoseOpen = (d: Sheet) => d.legendTotal >= 4 && d.legendTotal <= 9;
export const divineDiceOpen = (d: Sheet) => ['demi-dieu', 'dieu', 'alliance', 'sorcier'].includes(d.rangTier);

/** Une Échelle peut venir d'un Royaume : on défait le lien avec elle. */
export function removeEchelle(d: Sheet, id: string) {
	d.echelles = d.echelles.filter((e) => e.id !== id);
	for (const r of (Array.isArray(d.royaumes) ? d.royaumes : []) as { echelleId?: string | null }[]) if (r?.echelleId === id) r.echelleId = null;
}

export type Deed = 0 | 1 | 2 | 3;
/** Actes : 0 vide, 1 réussi, 2 réussi pour le Mythos (posé par l'ancien site, montré comme réussi), 3 échoué. */
export const deedState = (v: unknown): Deed => (v === true ? 1 : v === 1 || v === 2 || v === 3 ? v : 0);
/** Vide, puis réussi, puis échoué, puis vide. */
export const nextDeed = (v: unknown): Deed => ([1, 3, 3, 0] as const)[deedState(v)];

/** Types de cases de santé qui blessent ; « Sain » est l'Armure Dure. */
const HURTS: readonly string[] = WOUNDS;
/**
 * Coche ou décoche une case de santé. La cocher crée une Condition de Blessure active, que le joueur
 * renomme et remplit. La décocher rend la Blessure liée : à l'écran de proposer de la retirer.
 */
export function tickHealth(d: Sheet, mark: HealthMark, type: string): Condition | undefined {
	mark.checked = !mark.checked;
	const linked = mark.blessure ? d.conditions.find((c) => c.blessure?.id === mark.blessure) : undefined;
	if (!mark.checked) return linked;
	if (linked) linked.check = true;
	else if (HURTS.includes(type)) {
		mark.blessure = newId('bls');
		d.conditions.push({ name: mark.description, effet: '', resolution: '', check: true, blessure: { id: mark.blessure, sante: type } });
	}
}

/** La Cascade d'un Guide vit dans l'onglet Cascades : on la crée au premier nom écrit, puis on la renomme. */
export function nameGuideCascade(d: Sheet, slot: GuideSkill, nom: string) {
	slot.cascadeNom = nom;
	const linked = d.cascades.find((c) => c.id === slot.cascadeRef);
	if (linked) linked.nom = nom;
	else if (nom) {
		slot.cascadeRef = newId('casc');
		d.cascades.push({ id: slot.cascadeRef, nom, type: '', cout: '', effet: '' });
	}
}

/** Une blessure envoyée par le MJ. */
export interface Hurt {
	id: string;
	sante: Wound;
	name: string;
	from: string;
}
/** Barres de Vie où une case de ce niveau est encore libre, avec de quoi les distinguer. */
export function freeSegments(d: Sheet, sante: Wound): { label: string; mark: HealthMark }[] {
	const bars = d.formes.flatMap((f) => f.segments.map((s, i) => ({ f, s, i })));
	return bars.flatMap(({ f, s, i }) => {
		const mark = s.marks[sante].slice(0, segmentSize(f, sante)).find((m) => !m.checked);
		if (!mark) return [];
		return [{ label: [f.nom, f.segments.length > 1 && (s.nom || `Segment ${i + 1}`)].filter(Boolean).join(' · ') || 'Barre de Vie', mark }];
	});
}
/** La blessure est déjà sur la fiche. */
export const hasHurt = (d: Sheet, id: string) => d.conditions.some((c) => c.blessure?.id === id);
/** Coche la case et crée la Blessure, qui porte l'identifiant de l'envoi. */
export function takeHurt(d: Sheet, mark: HealthMark, h: Hurt) {
	if (mark.checked || hasHurt(d, h.id)) return;
	mark.checked = true;
	mark.blessure = h.id;
	d.conditions.push({ name: h.name || mark.description || h.sante, effet: h.from && `De la part de ${h.from}.`, resolution: '', check: true, blessure: { id: h.id, sante: h.sante } });
}

/** Nombre de cases d'un type de santé, bonus compris, et types qui en ont au moins une. */
export const segmentSize = (f: Forme, type: string) => f.segmentDefinition[type].count + f.segmentDefinition[type].casesBonus;
export const segmentTypes = (f: Forme) => SANTE.filter((t) => segmentSize(f, t) > 0);
