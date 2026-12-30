import { localDay } from '../time.ts';
import type { Archetype } from './archetypes.ts';
import { defenseOf, healVie, initiativeOf, prepareModel, prepareVie, vieText, type Modele, type Vie } from './vie.ts';

/**
 * Le registre du MJ tel qu'il est rangé dans Supabase (registres_mj.data). Même forme que l'ancien site :
 * les deux le lisent et l'écrivent tant qu'ils cohabitent. Ce que l'ancien site ne connaît pas va dans
 * `meta.v2` ou en plus sur chaque élément : il recopie ces champs sans y toucher.
 */
export interface Lien {
	/** L'élément visé. */
	id: string;
	note: string;
	/** Les PJ ne connaissent pas ce lien. */
	secret: boolean;
	/** Lien du Destin : sa puissance (0 ou absent : lien ordinaire). */
	destin?: number;
}
interface Base {
	id: string;
	tags: string[];
	/** Inconnu des PJ. */
	cache: boolean;
	liens: Lien[];
	notes: string;
	secrets: string;
	pistes: string;
}
export interface Pnj extends Base {
	nom: string;
	role: string;
	type: string;
	pantheon: string;
	attitude: string;
	attVal: string;
	etat: string;
	description: string;
	motivations: string;
	pouvoirs: string;
	/** « divinite:Baldr », « titan:… », « dragon:… » */
	codexRef: string;
	antArch: string;
	antNombre: string;
	antLeg: string;
	antDrive: string;
	antPrim: string;
	antPrimUse: string;
	antSec: string;
	antSecUse: string;
	antDes: string;
	antSante: string;
	antDef: string;
	antInit: string;
	antQual: string[];
	antEcl: string[];
	antNotes: string;
	/** Cases de santé cochées, exemplaire par exemplaire. */
	antDegs: number[];
	/** Barre de vie détaillée, comme celle des fiches ; la barre simple reste de côté pendant qu'elle sert. */
	vie?: Vie;
	/** Fiche de personnage du MJ qui lui sert de feuille. */
	fiche?: string;
	/** Chemins de ses images ; la première est son portrait. */
	images?: string[];
}
export interface Lieu extends Base {
	nom: string;
	/** Ancienne « Zone ou ville », jusqu'à ce que le MJ la range : « Fait partie de » la remplace. */
	zone: string;
	type: string;
	description: string;
	ambiance: string;
	mythique: string;
	atmosphere: string;
	champ: string;
	lat: string;
	lng: string;
	/** Sa place sur l'image du MJ, gardée à part de celle sur la carte du monde. */
	planLat: string;
	planLng: string;
	/** Sa frontière sur la carte du monde, et celle sur l'image du MJ (voir ui/border.ts). */
	contour: string;
	planContour: string;
	/** Le lieu dont il fait partie. */
	dans: string;
	/** Chemins de ses images ; la première est la principale. */
	images?: string[];
}
export interface Defi {
	titre: string;
	type: string;
	difficulte: string;
	complication: string;
	structure: string;
	description: string;
	pouvoirs: string;
}
export interface Quete extends Base {
	titre: string;
	type: string;
	statut: string;
	resume: string;
	accroche: string;
	objectifs: { texte: string; fait: boolean }[];
	defis: Defi[];
	recompenses: string;
}
/** Présence, Actes et supplément d'un PJ. */
export interface XpSolo {
	p?: boolean;
	ct?: boolean;
	lt?: boolean;
	autre?: number | string;
}
export interface XpGroupe {
	tousCT: boolean;
	moitie: number | string;
	pleine: number | string;
	jalons: number | string;
	histoire: boolean;
	autre: number | string;
}
export interface Seance extends Base {
	numero: string;
	date: string;
	titre: string;
	resume: string;
	xp: { solo: Record<string, XpSolo>; groupe: XpGroupe };
	/** Scènes prévues, dans l'ordre. */
	scenes?: string[];
	/** Quêtes visées. */
	quetes?: string[];
}
export interface Scene extends Base {
	titre: string;
	description: string;
	/** Lieu du registre. */
	lieu: string;
	/** PJ et PNJ présents. */
	qui: string[];
	quetes: string[];
	defis: Defi[];
	faite: boolean;
}
export interface NoteRapide {
	id: string;
	at: string;
	texte: string;
	seance: string;
}
/** Table aléatoire : une entrée par ligne. */
export interface Tirage {
	id: string;
	nom: string;
	entrees: string;
}
export type PjNote = Pick<Base, 'tags' | 'liens' | 'notes' | 'secrets' | 'pistes'>;

export interface Registre {
	version: number;
	meta: {
		titre: string;
		pitch: string;
		prochaine: string;
		v2: {
			scenes: Scene[];
			rapides: NoteRapide[];
			/** Séance et scène montrées dans « Jouer ». */
			seance: string;
			scene: string;
			/** Tension dépensée dans le combat en cours. */
			depensee: number;
			tables: Tirage[];
			/** Barres de vie à reprendre d'un PNJ à l'autre. */
			barres: Modele[];
			/** Places choisies sur la Toile. */
			toile: Record<string, { x: number; y: number }>;
			/** Vue de départ de la carte des lieux. */
			carte: { lat: number; lng: number; zoom: number } | null;
			/** La même, sur l'image du MJ. */
			cartePlan: { lat: number; lng: number; zoom: number } | null;
			/** « Acte de groupe de la table » : la quête que montre la Table, et la date du texte qu'elle y a mis. */
			groupe: { quete: string; date: string } | null;
		};
		[key: string]: unknown;
	};
	pools: { tension: number; [key: string]: unknown };
	pjNotes: Record<string, PjNote>;
	pnj: Pnj[];
	lieux: Lieu[];
	quetes: Quete[];
	seances: Seance[];
}
export type RawRegistre = Record<string, unknown>;

/** Ce que le MJ crée. Les PJ, eux, viennent des fiches. */
export interface Entities {
	pnj: Pnj;
	lieux: Lieu;
	quetes: Quete;
	seances: Seance;
	scenes: Scene;
}
export type EntityKind = keyof Entities;
export type Kind = 'pj' | EntityKind;

export const TYPES_PNJ = ['À préciser', 'Mortel', 'Scion', 'Divinité', 'Titan', 'Dragon', 'Mythos', 'Créature', 'Esprit / âme', 'Autre'];
export const ATTITUDES = ['Inconnue', 'Alliée', 'Amicale', 'Neutre', 'Méfiante', 'Hostile'];
export const ETATS = ['—', 'Vivant', 'Décédé', 'Disparu'];
export const TYPES_QUETE = [
	{ label: 'Actes', options: ['Acte à court terme', 'Acte à long terme', 'Acte de groupe', 'Acte Mythos', 'Acte de Couvée', 'Acte Mémoriel', 'Acte Draconique', 'Remémoration'] },
	{ label: 'Apothéose', options: ['Second Appel', 'La Séparation', 'Le Seuil', 'La Descente', 'Théophanie'] },
	'Autre'
];
export const STATUTS = ['Active', 'Idée', 'En pause', 'Terminée', 'Échouée'];
export const TYPES_DEFI = ['Action simple', 'Action mixte', 'Action complexe', 'Combat', 'Intrigue', 'Procédurale', 'Autre'];
/** Barème de Scion Hero (p. 189). */
export const XP = { presence: 1, ct: 1, tousCT: 2, lt: 3, moitie: 1, pleine: 1, jalon: 1, histoire: 5 };

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const objects = (v: unknown) => (Array.isArray(v) ? v : []).filter(isObject);
const strings = (v: unknown) => (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string');
export const num = (v: unknown) => {
	const n = parseFloat(String(v ?? ''));
	return Number.isFinite(n) ? n : 0;
};
/** Sans accents ni majuscules, pour comparer et chercher. */
export const plain = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’`]/g, "'").trim();
export const newId = (kind: string) => `${kind}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
/** Coordonnées sur la carte, ou rien si elles manquent ou n'ont pas de sens. */
export function place(l: { lat?: unknown; lng?: unknown }): { lat: number; lng: number } | null {
	const [lat, lng] = [l.lat, l.lng].map((v) => parseFloat(String(v ?? '').replace(',', '.')));
	return Math.abs(lat) <= 90 && Math.abs(lng) <= 360 ? { lat, lng } : null;
}
export const splitTags = (v: unknown): string[] => [...new Set((Array.isArray(v) ? v.map(String) : String(v ?? '').split(',')).map((s) => s.trim()).filter(Boolean))];

const base = (kind: EntityKind): Base => ({ id: newId(kind), tags: [], cache: false, liens: [], notes: '', secrets: '', pistes: '' });
export const newDefi = (): Defi => ({ titre: '', type: 'Action simple', difficulte: '', complication: '', structure: '', description: '', pouvoirs: '' });
export const BLANK: { [K in EntityKind]: () => Entities[K] } = {
	pnj: () => ({
		...base('pnj'), nom: '', role: '', type: 'À préciser', pantheon: '', attitude: 'Inconnue', attVal: '', etat: '—', description: '', motivations: '', pouvoirs: '', codexRef: '',
		antArch: '', antNombre: '', antLeg: '', antDrive: '', antPrim: '', antPrimUse: '', antSec: '', antSecUse: '', antDes: '', antSante: '', antDef: '', antInit: '', antQual: [], antEcl: [], antNotes: '', antDegs: []
	}),
	lieux: () => ({ ...base('lieux'), nom: '', zone: '', type: 'Lieu du Monde', description: '', ambiance: '', mythique: '', atmosphere: '', champ: '', lat: '', lng: '', planLat: '', planLng: '', contour: '', planContour: '', dans: '' }),
	quetes: () => ({ ...base('quetes'), titre: '', type: 'Autre', statut: 'Idée', resume: '', accroche: '', objectifs: [], defis: [], recompenses: '' }),
	seances: () => ({ ...base('seances'), numero: '', date: '', titre: '', resume: '', xp: { solo: {}, groupe: { tousCT: false, moitie: 0, pleine: 0, jalons: 0, histoire: false, autre: 0 } }, scenes: [], quetes: [] }),
	scenes: () => ({ ...base('scenes'), titre: '', description: '', lieu: '', qui: [], quetes: [], defis: [], faite: false })
};

/** Une valeur du même genre que le modèle, sinon celle du modèle. */
function fill<T extends object>(model: T, raw: Obj): T {
	const out: Obj = { ...raw };
	for (const [k, v] of Object.entries(model)) {
		const got = raw[k];
		if (typeof v === 'string') out[k] = got === null || got === undefined || typeof got === 'object' ? v : String(got);
		else if (typeof v === 'boolean') out[k] = !!got;
		else if (Array.isArray(v)) out[k] = Array.isArray(got) ? got : v;
		else if (got === null || got === undefined) out[k] = v;
	}
	return out as T;
}
const liens = (v: unknown): Lien[] => objects(v).map((l) => fill({ id: '', note: '', secret: false }, l)).filter((l) => l.id);
const defis = (v: unknown): Defi[] => objects(v).map((x) => fill(newDefi(), x));

function prepareEntity<K extends EntityKind>(kind: K, raw: Obj): Entities[K] {
	const e = fill(BLANK[kind](), raw);
	const o = e as unknown as Obj;
	e.tags = splitTags(raw.tags);
	e.liens = liens(raw.liens);
	if (kind === 'pnj') {
		o.antQual = splitTags(raw.antQual);
		o.antEcl = splitTags(raw.antEcl);
		// Très anciens registres : un seul exemplaire, dans un autre champ.
		const degs = (o.antDegs as unknown[]).length || raw.antDeg === undefined ? (o.antDegs as unknown[]) : [raw.antDeg];
		o.antDegs = degs.map((n) => Math.max(0, Math.floor(num(n))));
		delete o.antDeg;
		const vie = prepareVie(raw.vie);
		if (vie) o.vie = vie;
		else delete o.vie;
		if (o.type === 'Lieu mythique (Terra Incognita)') o.type = 'Autre';
	}
	if (kind === 'lieux' && (o.type === 'Lieu mythique (Terra Incognita)' || o.type === 'Monde mythique')) o.type = 'Terra Incognita';
	if (kind === 'quetes') o.objectifs = objects(raw.objectifs).map((x) => fill({ texte: '', fait: false }, x));
	if (kind === 'quetes' || kind === 'scenes') o.defis = defis(raw.defis);
	if (kind === 'seances') {
		const xp = isObject(raw.xp) ? raw.xp : {};
		o.xp = { ...xp, solo: isObject(xp.solo) ? xp.solo : {}, groupe: { ...BLANK.seances().xp.groupe, ...(isObject(xp.groupe) ? xp.groupe : {}) } };
	}
	for (const k of ['scenes', 'quetes', 'qui', 'images']) if (k in e) o[k] = strings(o[k]);
	return e;
}

const viewOf = (v: unknown, zoom: number) => (isObject(v) && place(v) ? { ...place(v)!, zoom: num(v.zoom) || zoom } : null);

export function prepareRegistre(source: RawRegistre | Registre | null): Registre {
	const raw = structuredClone(source ?? {}) as Obj;
	const meta = isObject(raw.meta) ? raw.meta : {};
	const v2 = isObject(meta.v2) ? meta.v2 : {};
	const pools = isObject(raw.pools) ? raw.pools : {};
	const pjNotes = isObject(raw.pjNotes) ? raw.pjNotes : {};
	const played = new Set(objects(raw.seances).map((s) => s.id));
	const all = <K extends EntityKind>(kind: K, list: unknown) => objects(list).map((e) => prepareEntity(kind, e));
	return {
		...raw,
		version: num(raw.version) || 3,
		meta: {
			...fill({ titre: '', pitch: '', prochaine: '' }, meta),
			v2: {
				...fill({ seance: '', scene: '', depensee: 0 }, v2),
				scenes: all('scenes', v2.scenes),
				// Une séance supprimée ne garde pas ses notes avec elle.
				rapides: objects(v2.rapides).map((n) => fill({ id: '', at: '', texte: '', seance: '' }, n)).map((n) => (played.has(n.seance) ? n : { ...n, seance: '' })),
				tables: objects(v2.tables).map((t) => fill({ id: '', nom: '', entrees: '' }, t)),
				barres: objects(v2.barres).map(prepareModel),
				toile: Object.fromEntries(Object.entries(isObject(v2.toile) ? v2.toile : {}).filter(([, p]) => isObject(p) && Number.isFinite(p.x) && Number.isFinite(p.y))) as Registre['meta']['v2']['toile'],
				carte: viewOf(v2.carte, 11),
				cartePlan: viewOf(v2.cartePlan, 3),
				groupe: isObject(v2.groupe) && v2.groupe.quete ? fill({ quete: '', date: '' }, v2.groupe) : null
			}
		},
		pools: { ...pools, tension: Math.max(0, num(pools.tension)) },
		pjNotes: Object.fromEntries(Object.entries(pjNotes).filter((x): x is [string, Obj] => isObject(x[1])).map(([id, n]) => [id, { ...fill({ notes: '', secrets: '', pistes: '' }, n), tags: splitTags(n.tags), liens: liens(n.liens) }])),
		pnj: all('pnj', raw.pnj),
		lieux: all('lieux', raw.lieux),
		quetes: all('quetes', raw.quetes),
		seances: all('seances', raw.seances)
	};
}

/** Images d'un PNJ ou d'un lieu, au plus. */
export const MAX_IMAGES = 8;
/** Toutes les images que le registre montre. */
export const imagesOf = (r: Registre) => [...r.pnj, ...r.lieux].flatMap((e) => e.images ?? []);
/** Retire les images qui ne répondent pas au critère. */
export function keepImages(r: Registre, ok: (path: string) => boolean) {
	for (const e of [...r.pnj, ...r.lieux]) if (e.images) e.images = e.images.filter(ok);
	return r;
}

/** La liste où un genre d'élément est rangé. */
export const listOf = <K extends EntityKind>(r: Registre, kind: K) => (kind === 'scenes' ? r.meta.v2.scenes : r[kind as 'pnj']) as unknown as Entities[K][];

/** Retire un élément et tout ce qui y menait. */
export function removeEntity(r: Registre, kind: EntityKind, id: string) {
	const list = listOf(r, kind);
	const [gone] = list.splice(list.findIndex((e) => e.id === id), 1);
	delete r.meta.v2.toile[id];
	const without = (ids: string[]) => ids.filter((x) => x !== id);
	for (const e of [...r.pnj, ...r.lieux, ...r.quetes, ...r.seances, ...r.meta.v2.scenes, ...Object.values(r.pjNotes)]) if (e.liens.some((l) => l.id === id)) e.liens = e.liens.filter((l) => l.id !== id);
	// Les lieux qu'il contenait restent, un cran plus haut.
	const above = kind === 'lieux' ? (gone as Lieu).dans : '';
	for (const l of r.lieux) if (l.dans === id) l.dans = above;
	if (r.meta.v2.groupe?.quete === id) r.meta.v2.groupe = null;
	// Ses notes rapides restent, à rattacher à une autre séance.
	for (const n of r.meta.v2.rapides) if (n.seance === id) n.seance = '';
	for (const s of r.seances) {
		if (s.scenes?.includes(id)) s.scenes = without(s.scenes);
		if (s.quetes?.includes(id)) s.quetes = without(s.quetes);
	}
	for (const s of r.meta.v2.scenes) {
		if (s.lieu === id) s.lieu = '';
		if (s.qui.includes(id)) s.qui = without(s.qui);
		if (s.quetes.includes(id)) s.quetes = without(s.quetes);
	}
}

/* ---------- Lieux dans un lieu ---------- */
/** Ce lieu et tous ceux qu'il contient, de proche en proche : aucun ne peut le contenir à son tour. */
export function within(lieux: Pick<Lieu, 'id' | 'dans'>[], id: string): string[] {
	const all = [id];
	for (const x of all) all.push(...lieux.filter((l) => l.dans === x && !all.includes(l.id)).map((l) => l.id));
	return all;
}
/** Les lieux qui le contiennent, du plus grand au plus proche. */
export function above<T extends Pick<Lieu, 'id' | 'dans'>>(lieux: T[], id: string): T[] {
	const seen = new Set([id]);
	const path: T[] = [];
	let at = lieux.find((l) => l.id === id);
	while (at?.dans && !seen.has(at.dans)) {
		seen.add(at.dans);
		at = lieux.find((l) => l.id === at!.dans);
		if (at) path.unshift(at);
	}
	return path;
}
export interface Zone {
	name: string;
	/** Lieux qui la portent encore. */
	places: Lieu[];
	/** Le lieu du même nom, s'il existe. */
	into?: Lieu;
}
/** Les zones écrites avant « Fait partie de », à ranger. */
export function zonesOf(lieux: Lieu[]): Zone[] {
	const zones = new Map<string, Zone>();
	for (const l of lieux) {
		const name = l.zone.trim();
		const key = plain(name);
		if (!key) continue;
		const z = zones.get(key) ?? { name, places: [], into: lieux.find((x) => plain(x.nom.trim()) === key) };
		z.places.push(l);
		zones.set(key, z);
	}
	return [...zones.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
/**
 * Range les lieux d'une zone dans le lieu du même nom, créé au besoin. Un lieu qui fait déjà partie d'un autre
 * garde son parent : la zone devient une étiquette, sauf si l'un de ses parents porte déjà ce nom.
 */
export function settleZone(r: Pick<Registre, 'lieux'>, name: string) {
	const zone = zonesOf(r.lieux).find((z) => plain(z.name) === plain(name.trim()));
	if (!zone) return;
	let into = zone.into;
	if (!into && zone.places.some((l) => !l.dans)) {
		// Connu des joueurs dès que l'un de ses lieux l'est : ils en lisaient déjà la zone.
		into = { ...BLANK.lieux(), nom: zone.name, cache: zone.places.every((l) => l.cache) };
		r.lieux.push(into);
	}
	for (const l of zone.places) {
		l.zone = '';
		if (l.id === into?.id || above(r.lieux, l.id).some((x) => plain(x.nom.trim()) === plain(zone.name))) continue;
		if (into && !l.dans && !within(r.lieux, l.id).includes(into.id)) l.dans = into.id;
		else if (!l.tags.some((t) => plain(t) === plain(zone.name))) l.tags.push(zone.name);
	}
}
/** Range chaque élément sous celui qui le contient, dans l'ordre reçu. Un parent absent de la liste ne compte pas. */
export function nested<T extends { id: string }>(items: T[], parentOf: (item: T) => string | undefined): { item: T; depth: number }[] {
	const known = new Set(items.map((i) => i.id));
	const rows: { item: T; depth: number }[] = [];
	const seen = new Set<string>();
	const add = (item: T, depth: number) => {
		if (seen.has(item.id)) return;
		seen.add(item.id);
		rows.push({ item, depth });
		for (const x of items) if (parentOf(x) === item.id) add(x, depth + 1);
	};
	for (const i of items) if (!known.has(parentOf(i) ?? '')) add(i, 0);
	// Deux lieux qui se contiennent l'un l'autre, venus de deux appareils : ils restent dans la liste.
	for (const i of items) add(i, 0);
	return rows;
}

/** Une copie, avec sa propre identité et une santé intacte. */
export function copyEntity<K extends EntityKind>(e: Entities[K], kind: K, name: string): Entities[K] {
	const copy = { ...structuredClone(e), id: newId(kind) };
	if (kind === 'pnj') {
		(copy as Pnj).antDegs = [];
		if ((copy as Pnj).vie) healVie((copy as Pnj).vie!);
	}
	if (kind === 'scenes') (copy as Scene).faite = false;
	// Deux frontières identiques se cacheraient l'une l'autre.
	if (kind === 'lieux') Object.assign(copy, { contour: '', planContour: '' });
	if ('nom' in copy) copy.nom = name;
	else copy.titre = name;
	return copy;
}
/** « Gardes 2 », « Gardes 3 »… : le premier numéro libre. */
export function nextName(name: string, taken: string[]): string {
	const stem = name.replace(/ \d+$/, '');
	let n = 2;
	while (taken.includes(`${stem} ${n}`)) n++;
	return `${stem} ${n}`;
}

/* ---------- Titres et dates ---------- */
export const titleOf = (kind: EntityKind, e: Entities[EntityKind]): string => {
	if (kind === 'seances') {
		const s = e as Seance;
		return [s.numero && `Séance ${s.numero}`, s.titre].filter(Boolean).join(' · ') || 'Séance sans titre';
	}
	return ('nom' in e ? e.nom : e.titre).trim() || 'Sans nom';
};
export const today = localDay;
export function dateText(iso: string): string {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
	return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: +m[1] === new Date().getFullYear() ? undefined : 'numeric' }) : iso;
}
/** De la plus récente à la plus ancienne. */
export const bySession = (a: Seance, b: Seance) => num(b.numero) - num(a.numero) || b.date.localeCompare(a.date);
/** Pas encore jouée : prévue pour plus tard, ou sans résumé si c'est aujourd'hui ou sans date. */
export const isComing = (s: Seance, now = today()) => s.date > now || ((!s.date || s.date === now) && !s.resume.trim());
/** La prochaine datée ; sinon celle qui suit la dernière jouée, ou la plus récente. Reçoit les séances dans l'ordre de `bySession`. */
export function upcoming(sessions: Seance[], now = today()): Seance | undefined {
	const played = sessions.findIndex((s) => !isComing(s, now));
	return sessions.findLast((s) => s.date && isComing(s, now)) ?? sessions[Math.max(0, played - 1)];
}

/** Ce que la Table montre d'une quête : son titre et son résumé, ses jalons comme étapes. Les [[Noms]] y sont de simples noms. */
export const onTable = (q: Pick<Quete, 'titre' | 'resume' | 'objectifs'>) => ({
	body: [q.titre, q.resume].map((t) => flat(t)).filter(Boolean).join('\n\n'),
	steps: q.objectifs.map((o) => ({ body: flat(o.texte), validated: o.fait })).filter((s) => s.body)
});

/* ---------- XP d'une séance ---------- */
export function xpGroup(s: Seance): number {
	const g = s.xp.groupe;
	return (g.tousCT ? XP.tousCT : 0) + num(g.moitie) * XP.moitie + num(g.pleine) * XP.pleine + num(g.jalons) * XP.jalon + (g.histoire ? XP.histoire : 0) + num(g.autre);
}
/** Un PJ absent ne gagne rien. */
export function xpFor(s: Seance, pj: string): number {
	const x = s.xp.solo[pj];
	return x?.p ? XP.presence + (x.ct ? XP.ct : 0) + (x.lt ? XP.lt : 0) + num(x.autre) + xpGroup(s) : 0;
}
/** Réserve commune : deux par joueur. */
export const momentumMax = (pjs: number) => Math.max(2, 2 * pjs);

/* ---------- Combat d'un PNJ ---------- */
export const copies = (p: Pnj) => Math.max(1, Math.min(30, Math.floor(num(p.antNombre))));
export const health = (p: Pnj) => Math.max(0, Math.min(60, Math.floor(num(p.antSante))));
/** Réserves de dés d'un PNJ. */
export const POOLS = [['antPrim', 'Primaire'], ['antSec', 'Secondaire'], ['antDes', 'Désespoir']] as const;
/** Nombre de dés écrit au début d'une réserve : « 9 », « 7 dés »… */
export const poolSize = (v: string) => parseInt(v, 10) || 0;
export const hasCombat = (p: Pnj) => !!(p.antArch || p.antDrive || p.antPrim || p.antSec || p.antDes || p.antSante || p.antDef || p.antInit || p.antNotes || p.vie?.on || p.antQual.length || p.antEcl.length);
/** Un clic coche jusqu'à cette case ; sur la dernière cochée, il la décoche. */
export function hit(p: Pnj, copy: number, box: number) {
	const degs = Array.from({ length: copies(p) }, (_, i) => p.antDegs[i] ?? 0);
	degs[copy] = degs[copy] === box + 1 ? box : box + 1;
	p.antDegs = degs;
}
/** Une case de plus ou de moins. Les cases vides partent d'abord, et il en reste toujours une. */
export function resize(p: Pnj, by: 1 | -1) {
	const max = Math.max(1, Math.min(60, health(p) + by));
	p.antDegs = p.antDegs.map((n) => Math.min(n, health(p), max));
	p.antSante = `${max}`;
}
export const fighterName = (p: Pnj) => `${p.nom.trim() || 'PNJ'}${copies(p) > 1 ? ` ×${copies(p)}` : ''}`;
export function applyArchetype(p: Pnj, a: Archetype) {
	Object.assign(p, { antArch: a.nom, antPrim: `${a.prim}`, antSec: `${a.sec}`, antDes: `${a.des}`, antSante: `${a.sante}`, antDef: `${a.def}`, antInit: `${a.init}` });
	if (a.extras && !p.antNotes.includes(a.extras)) p.antNotes = [p.antNotes.trim(), `${a.nom} (${a.ref}) : ${a.extras}`].filter(Boolean).join('\n');
}
/** Bloc de statistiques en texte, à coller ailleurs. */
export function combatText(p: Pnj): string {
	return [
		`${p.nom || p.antArch || 'Antagoniste'}${p.antArch ? ` — ${p.antArch}` : ''}${copies(p) > 1 ? ` ×${copies(p)}` : ''}`,
		p.antDrive && `Motivation : ${p.antDrive}`,
		p.antPrim && `Réserve primaire (${p.antPrim})${p.antPrimUse && ` : ${p.antPrimUse}`}`,
		p.antSec && `Réserve secondaire (${p.antSec})${p.antSecUse && ` : ${p.antSecUse}`}`,
		p.antDes && `Réserve de désespoir : ${p.antDes}`,
		[!p.vie?.on && p.antSante && `Santé : ${p.antSante}`, defenseOf(p) && `Défense : ${defenseOf(p)}`, initiativeOf(p) && `Initiative : ${initiativeOf(p)}`].filter(Boolean).join(' · '),
		p.vie?.on && vieText(p.vie),
		p.antQual.length && `Qualités : ${p.antQual.join(', ')}`,
		p.antEcl.length && `Éclats : ${p.antEcl.join(', ')}`,
		p.antNotes
	]
		.filter(Boolean)
		.join('\n');
}

/** PNJ rempli depuis une entrée du Codex. */
export function fromCodex(kind: 'divinite' | 'titan' | 'dragon', row: Obj): Pnj {
	const text = (v: unknown) => (typeof v === 'string' ? v : '');
	const list = (label: string, v: unknown) => (strings(v).length ? `${label} : ${strings(v).join(', ')}.` : '');
	return {
		...BLANK.pnj(),
		nom: text(row.nom),
		role: text(row.titre),
		type: { divinite: 'Divinité', titan: 'Titan', dragon: 'Dragon' }[kind],
		pantheon: text(row.pantheon) || (row.envolee ? `Envolée ${text(row.envolee)}` : ''),
		codexRef: `${kind}:${text(row.nom)}`,
		pouvoirs: [list('Vocations', row.vocations), list('Sphères', row.spheres), list('Magies', row.magies), row.ref && `(${text(row.ref)})`].filter(Boolean).join('\n')
	};
}

/* ---------- Recherche ---------- */
/** Tous les textes d'un élément, sauf ses identifiants. */
export function textOf(e: object): string {
	const parts: string[] = [];
	const walk = (v: unknown) => {
		if (typeof v === 'string') parts.push(v);
		else if (Array.isArray(v)) v.forEach(walk);
		else if (isObject(v)) for (const [k, x] of Object.entries(v)) if (!['id', 'lieu', 'dans', 'qui', 'quetes', 'scenes', 'xp', 'fiche', 'images', 'planLat', 'planLng', 'contour', 'planContour', 'active'].includes(k)) walk(x);
	};
	walk(e);
	return plain(parts.join(' '));
}
/** Tous les mots doivent y être ; ceux dont le titre suffit passent devant. */
export function search<T extends { title: string; text: string }>(items: T[], query: string, max = 20): T[] {
	const words = plain(query).split(/\s+/).filter(Boolean);
	if (!words.length) return [];
	const has = (text: string) => words.every((w) => text.includes(w));
	return items
		.map((item) => ({ item, title: plain(item.title) }))
		.filter(({ item, title }) => has(`${title} ${item.text}`))
		.sort((a, b) => Number(has(b.title)) - Number(has(a.title)) || a.title.localeCompare(b.title, 'fr'))
		.slice(0, max)
		.map((x) => x.item);
}
/** Coupe un texte autour des [[Noms]] qu'il cite. */
export const citations = (text: string): { text: string; cited: boolean }[] =>
	text.split(/\[\[([^\]]+)\]\]/).map((t, i) => ({ text: t, cited: i % 2 === 1 })).filter((p) => p.text);

/** Hors du registre, [[Nom]] n'est plus qu'un nom. */
export const flat = (text: string) => citations(text.trim()).map((p) => p.text).join('');

/* ---------- Tables aléatoires ---------- */
export const entries = (t: Tirage) => t.entrees.split('\n').map((l) => l.trim()).filter(Boolean);
/** Une entrée au hasard, différente de la précédente quand c'est possible. */
export function draw(t: Tirage, last = '', random = Math.random): string {
	const all = entries(t);
	const others = all.filter((e) => e !== last);
	const pool = others.length ? others : all;
	return pool[Math.floor(random() * pool.length)] ?? '';
}

/* ---------- Fichier de sauvegarde ---------- */
/** Contenu d'un fichier : le registre et ce qu'il faut dire avant de remplacer quoi que ce soit. */
export interface Imported {
	data: Registre;
	/** Table d'où vient le fichier. */
	from: string;
	/** PJ d'un très ancien registre, sans fiche à leur nom : leurs notes ne sont pas reprises. */
	lost: string[];
}
/** Lit un fichier de sauvegarde, de ce site ou de l'ancien. Lève une erreur lisible s'il ne convient pas. */
export function readBackup(text: string, sheets: { id: string; name: string; player: string }[]): Imported {
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch {
		throw new Error('Ce fichier est abîmé, ou n’est pas une sauvegarde.');
	}
	if (!isObject(raw) || !['pnj', 'lieux', 'quetes', 'seances'].some((k) => Array.isArray(raw[k]))) throw new Error('Ce fichier n’est pas une sauvegarde de registre.');
	const { table, pj, ...rest } = raw;
	const data = prepareRegistre(rest);
	const lost: string[] = [];
	// Très anciens registres : les PJ y étaient tenus à la main. On les rattache aux fiches par leur nom ou celui du joueur.
	const now = new Map<string, string>();
	for (const old of objects(pj)) {
		const keys = [plain(old.nom), plain(old.joueur)].filter(Boolean);
		const sheet = sheets.find((s) => keys.includes(plain(s.name)) || keys.includes(plain(s.player)));
		if (!sheet) {
			lost.push(String(old.nom || old.joueur || 'Sans nom'));
			continue;
		}
		now.set(String(old.id), sheet.id);
		const notes = [old.notes, old.motivations && `Motivations : ${old.motivations}`].filter(Boolean).join('\n\n');
		data.pjNotes[sheet.id] = { ...fill({ notes: '', secrets: '', pistes: '' }, { secrets: old.secrets, pistes: old.pistes, notes }), tags: splitTags(old.tags), liens: liens(old.liens) };
	}
	if (now.size) {
		for (const e of [...data.pnj, ...data.lieux, ...data.quetes, ...data.seances, ...Object.values(data.pjNotes)]) for (const l of e.liens) l.id = now.get(l.id) ?? l.id;
		for (const s of data.seances) s.xp.solo = Object.fromEntries(Object.entries(s.xp.solo).map(([id, x]) => [now.get(id) ?? id, x]));
	}
	return { data, from: isObject(table) ? String(table.name ?? '') : '', lost };
}
/** Fichier de sauvegarde, lisible aussi par l'ancien site. */
export const backup = (r: Registre, table: { code: string; name: string }) => JSON.stringify({ table: { code: table.code, name: table.name }, ...r }, null, 2);
