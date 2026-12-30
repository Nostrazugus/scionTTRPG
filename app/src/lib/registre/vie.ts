import { segmentSize, segmentTypes } from '../fiche/rules.ts';
import { SANTE, type SegmentRow } from '../fiche/sheet.ts';
import { copies, health, newId, num, plain, type Pnj } from './registre.ts';

/**
 * Barre de vie détaillée d'un PNJ : les Formes, Segments et types de cases des fiches. Les blessures sont rangées à part
 * (`marks`), exemplaire par exemplaire : `marks['0/seg-1/Meurtri/2']` est le nom de la blessure, vide si elle n'en a pas.
 */
export interface FormePnj {
	id: string;
	nom: string;
	/** Vides : celles du PNJ. */
	def: string;
	init: string;
	/** Les mêmes cases pour chacun de ses Segments. */
	segmentDefinition: Record<string, SegmentRow>;
	segments: { id: string; nom: string }[];
	marks: Record<string, string>;
}
export interface Vie {
	/** Fausse : le PNJ est revenu à sa barre simple, celle-ci attend. */
	on: boolean;
	/** La Forme qu'il a en ce moment. */
	active: string;
	formes: FormePnj[];
}
/** Une barre à reprendre d'un PNJ à l'autre. */
export interface Modele {
	id: string;
	nom: string;
	formes: FormePnj[];
}

/** L'Armure Dure protège : elle ne compte ni dans la vie, ni dans la pénalité. */
const HURTS = SANTE.filter((t) => t !== 'Sain');
export const typeLabel = (type: string) => (type === 'Sain' ? 'Armure Dure' : type);
export const MAX_CASES = 30;
export const MAX_SEGMENTS = 12;

const newSegment = (nom = '') => ({ id: newId('seg'), nom });
export const newFormePnj = (nom = '', contusions = 0): FormePnj => ({
	id: newId('forme'), nom, def: '', init: '',
	segmentDefinition: Object.fromEntries(SANTE.map((t) => [t, { count: t === 'Contusion' ? contusions : 0, casesBonus: 0, penalite: 0 }])),
	segments: [newSegment()],
	marks: {}
});

export const markKey = (copy: number, segment: string, type: string, box: number) => `${copy}/${segment}/${type}/${box}`;
export const activeForme = (v: Vie): FormePnj => v.formes.find((f) => f.id === v.active) ?? v.formes[0];
const shape = (p: Pnj) => (p.vie?.on ? activeForme(p.vie) : undefined);
export const defenseOf = (p: Pnj) => shape(p)?.def.trim() || p.antDef;
export const initiativeOf = (p: Pnj) => shape(p)?.init.trim() || p.antInit;

/** Passe à la barre détaillée : celle qu'il avait déjà, sinon sa Santé et ses blessures, toutes en Contusion. */
export function detail(p: Pnj) {
	if (p.vie) return void (p.vie.on = true);
	const f = newFormePnj('', Math.max(1, health(p)));
	for (let copy = 0; copy < copies(p); copy++) for (let i = 0; i < Math.min(health(p), p.antDegs[copy] ?? 0); i++) f.marks[markKey(copy, f.segments[0].id, 'Contusion', i)] = '';
	p.vie = { on: true, active: f.id, formes: [f] };
}
export function healVie(v: Vie) {
	for (const f of v.formes) f.marks = {};
}
export function toggle(f: FormePnj, key: string) {
	if (key in f.marks) delete f.marks[key];
	else f.marks[key] = '';
}
export const segmentName = (f: FormePnj, i: number) => f.segments[i].nom.trim() || `Segment ${i + 1}`;
export const formeName = (v: Vie, i: number) => v.formes[i].nom.trim() || `Forme ${i + 1}`;
/** Cases de vie d'un Segment, sans l'Armure Dure. */
export const segmentLife = (f: FormePnj) => HURTS.reduce((n, t) => n + segmentSize(f, t), 0);

/** Cases cochées d'un Segment, du type le plus léger au plus grave. */
export const ticked = (f: FormePnj, copy: number, segment: string) =>
	segmentTypes(f).flatMap((type) => Array.from({ length: segmentSize(f, type) }, (_, i) => ({ type, key: markKey(copy, segment, type, i) })).filter((m) => m.key in f.marks));
export const segmentOut = (f: FormePnj, copy: number, segment: string) => segmentLife(f) > 0 && ticked(f, copy, segment).filter((m) => m.type !== 'Sain').length >= segmentLife(f);
/** Il tombe quand tous les Segments de sa Forme sont hors combat. */
export const formeOut = (f: FormePnj, copy: number) => f.segments.length > 0 && f.segments.every((s) => segmentOut(f, copy, s.id));
/** Pénalité de la case cochée la plus grave, parmi les types qui en ont une. */
export function penalty(f: FormePnj, copy: number): number {
	const on = new Set(f.segments.flatMap((s) => ticked(f, copy, s.id).map((m) => m.type)));
	const worst = HURTS.findLast((t) => on.has(t) && f.segmentDefinition[t].penalite);
	return worst ? f.segmentDefinition[worst].penalite : 0;
}
export const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`.replace('-', '−'));
/** Une blessure compte tant que sa case existe. */
export const isHurt = (v: Vie) => v.formes.some((f) => Object.keys(f.marks).length > 0);

/** Les blessures d'un Segment partent avec lui. */
export function dropSegment(f: FormePnj, id: string) {
	f.segments = f.segments.filter((s) => s.id !== id);
	for (const k of Object.keys(f.marks)) if (k.split('/')[1] === id) delete f.marks[k];
}
export function addForme(v: Vie) {
	const f = newFormePnj('', 1);
	v.formes.push(f);
	v.active = f.id;
}
export function dropForme(v: Vie, id: string) {
	if (v.formes.length < 2) return;
	v.formes = v.formes.filter((f) => f.id !== id);
	if (v.active === id) v.active = v.formes[0].id;
}

/* ---------- Qualité « Segmenté » (Titanomachy p. 100) ---------- */
export const isSegmented = (p: Pnj) => p.antQual.some((q) => plain(q).replace(/\s*\(.*$/, '') === 'segmente');
/** Crée les Segments qui manquent à sa Forme. `cases` : par Segment, s'il n'avait pas encore de barre détaillée. */
export function makeSegments(p: Pnj, count: number, cases: number) {
	const first = !p.vie;
	detail(p);
	const f = activeForme(p.vie!);
	if (first) {
		f.segmentDefinition.Contusion.count = cases;
		// Une blessure au-delà des cases qui restent ne reviendrait pas toute seule plus tard.
		for (const k of Object.keys(f.marks)) if (Number(k.split('/')[3]) >= cases) delete f.marks[k];
	}
	while (f.segments.length < Math.min(count, MAX_SEGMENTS)) f.segments.push(newSegment());
}

/* ---------- Modèles ---------- */
/** Les mêmes Formes, sans blessure et avec leur propre identité. */
const fresh = (formes: FormePnj[]): FormePnj[] => formes.map((f) => ({
	id: newId('forme'), nom: f.nom, def: f.def, init: f.init,
	segmentDefinition: Object.fromEntries(Object.entries(f.segmentDefinition).map(([t, r]) => [t, { ...r }])),
	segments: f.segments.map((s) => newSegment(s.nom)),
	marks: {}
}));
export const toModel = (nom: string, v: Vie): Modele => ({ id: newId('barre'), nom, formes: fresh(v.formes) });
export function takeModel(p: Pnj, m: Modele) {
	const formes = fresh(m.formes);
	p.vie = { on: true, active: formes[0].id, formes };
}
/* ---------- Ce que les joueurs lisent ---------- */
/** Son état en un mot, sur les cases de sa Forme et de tous ses exemplaires, sans l'Armure Dure. Vide : il n'a pas de cases. */
export function stateOf(p: Pnj): string {
	const n = copies(p);
	const f = shape(p);
	const max = f ? f.segments.length * segmentLife(f) : health(p);
	if (!max) return '';
	const taken = Array.from({ length: n }, (_, i) =>
		f ? f.segments.reduce((sum, s) => sum + ticked(f, i, s.id).filter((m) => m.type !== 'Sain').length, 0) : Math.min(max, p.antDegs[i] ?? 0));
	const all = taken.reduce((a, b) => a + b, 0);
	if (all >= max * n) return 'Hors combat';
	const word = !all ? 'Indemne' : all * 2 < max * n ? 'Blessé' : 'Mal en point';
	return n > 1 ? `${word} · ${taken.filter((x) => x < max).length} debout` : word;
}

const many = (n: number, one: string) => `${n} ${one}${n > 1 ? 's' : ''}`;
export const barSummary = (formes: FormePnj[]) =>
	[many(formes.length, 'Forme'), many(formes.reduce((n, f) => n + f.segments.length, 0), 'Segment'), many(formes.reduce((n, f) => n + f.segments.length * segmentLife(f), 0), 'case')].join(' · ');

/** Ses Formes en texte, à coller ailleurs. */
export const vieText = (v: Vie) =>
	v.formes.map((f, i) => {
		const cases = segmentTypes(f).map((t) => `${typeLabel(t)} ${segmentSize(f, t)}${f.segmentDefinition[t].penalite ? ` (${signed(f.segmentDefinition[t].penalite)})` : ''}`).join(', ');
		const parts = f.segments.length > 1 ? ` ; ${f.segments.length} Segments (${f.segments.map((_, n) => segmentName(f, n)).join(', ')}), chacun` : '';
		const own = [f.def.trim() && `Défense ${f.def.trim()}`, f.init.trim() && `Initiative ${f.init.trim()}`].filter(Boolean).join(', ');
		return `${v.formes.length > 1 || f.nom.trim() ? `Vie, ${formeName(v, i)}` : 'Vie'}${own && ` [${own}]`}${parts} : ${cases || 'aucune case'}`;
	}).join('\n');

/* ---------- Relire ce qui est enregistré ---------- */
type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const objects = (v: unknown) => (Array.isArray(v) ? v : []).filter(isObject);
const text = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
const whole = (v: unknown) => Math.max(0, Math.min(MAX_CASES, Math.floor(num(v))));

function prepareForme(raw: Obj, i: number): FormePnj {
	const def = isObject(raw.segmentDefinition) ? raw.segmentDefinition : {};
	const row = (v: unknown) => (isObject(v) ? { count: whole(v.count), casesBonus: whole(v.casesBonus), penalite: Math.trunc(num(v.penalite)) } : { count: 0, casesBonus: 0, penalite: 0 });
	return {
		...raw,
		id: text(raw.id) || `forme-${i}`,
		nom: text(raw.nom), def: text(raw.def), init: text(raw.init),
		segmentDefinition: Object.fromEntries(SANTE.map((t) => [t, row(def[t])])),
		segments: objects(raw.segments).map((s, n) => ({ ...s, id: text(s.id) || `seg-${n}`, nom: text(s.nom) })),
		marks: Object.fromEntries(Object.entries(isObject(raw.marks) ? raw.marks : {}).map(([k, v]) => [k, text(v)]))
	};
}
const prepareFormes = (v: unknown) => {
	const formes = objects(v).map(prepareForme);
	return formes.length ? formes : [{ ...newFormePnj('', 1), id: 'forme-0', segments: [{ id: 'seg-0', nom: '' }] }];
};
export function prepareVie(raw: unknown): Vie | undefined {
	if (!isObject(raw)) return;
	const formes = prepareFormes(raw.formes);
	return { ...raw, on: !!raw.on, active: formes.some((f) => f.id === raw.active) ? String(raw.active) : formes[0].id, formes };
}
export const prepareModel = (raw: Obj, i: number): Modele => ({ ...raw, id: text(raw.id) || `barre-${i}`, nom: text(raw.nom), formes: prepareFormes(raw.formes) });
