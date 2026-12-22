import type { Row, ScionData } from '#lib/data/scion-data.ts';
import { ARCHETYPES, type Archetype } from './archetypes.ts';
import { num, plain, type Pnj } from './registre.ts';

/** Qualité ou Éclat retenu par le générateur. */
export interface Pick {
	nom: string;
	/** « feu » dans « Vulnérabilité (feu) ». */
	prec: string;
	/** Gardé au prochain tirage. */
	lock: boolean;
	/** Venu tout seul : de l'archétype, ou demandé par une autre Qualité ou un Éclat. */
	auto: '' | 'arch' | 'dep';
}
export interface Draft {
	arch: string;
	nombre: string;
	nom: string;
	drive: string;
	primUse: string;
	secUse: string;
	/** « titan:Typhon », « divinite:Loki », « dragon:… » */
	patron: string;
	nq: string;
	ne: string;
	/** Livres où tirer ; null : ceux du niveau de l'archétype. */
	livres: string[] | null;
	cat: string;
	prereq: boolean;
	q: Pick[];
	e: Pick[];
	talent: string;
	/** Ajustements cochés ou décochés à la main. */
	adj: Record<string, boolean>;
}
export type Deck = 'q' | 'e';
type Lists = ScionData['lists'];
type Random = () => number;

export const newDraft = (): Draft => ({ arch: 'Rival', nombre: '1', nom: '', drive: '', primUse: '', secUse: '', patron: '', nq: '1', ne: '1', livres: null, cat: '', prereq: true, q: [], e: [], talent: '', adj: {} });

export const LIVRES = ['Origin', 'Hero', 'Titanomachy', 'Demigod', 'God'];
const TIER: Record<string, number> = { Origin: 1, Hero: 2, Titanomachy: 2, Demigod: 3, God: 4 };
const LIST = { q: 'qualites', e: 'eclats' } as const;
const text = (v: unknown) => (typeof v === 'string' ? v : '');
const pick = <T>(list: T[], random: Random): T | undefined => list[Math.floor(random() * list.length)];

export const archOf = (g: Draft): Archetype => ARCHETYPES.find((a) => a.nom === g.arch) ?? ARCHETYPES[0];
export const booksOf = (g: Draft) => g.livres ?? LIVRES.filter((b) => TIER[b] <= (TIER[archOf(g).livre] ?? 2));
export const rowOf = (lists: Lists, deck: Deck, nom: string): Row | undefined => lists[LIST[deck]]?.find((r) => plain(r.nom) === plain(nom));
/** « Les Rejetons n'ont pas d'Éclats. » */
export const noEclats = (a: Archetype) => /n'ont pas d'[ée]clats/i.test(a.extras);
/** Archétype qui reçoit un Talent d'une Vocation de son Titan. */
export const wantsTalent = (a: Archetype) => /Talent d'une des Vocations/i.test(a.extras);
/** Qualités nommées dans les particularités de l'archétype. */
function given(lists: Lists, a: Archetype) {
	const extras = plain(a.extras);
	return (lists.qualites ?? []).flatMap((q) => {
		const name = plain(q.nom);
		const at = name.length > 3 ? extras.indexOf(name) : -1;
		return at < 0 ? [] : [{ nom: text(q.nom), optional: /si approprie/.test(extras.slice(at + name.length, at + name.length + 22)) }];
	});
}

export const PATRONS = { titan: 'titans', divinite: 'divinites', dragon: 'dragons' } as const;
export function patronOf(lists: Lists, ref: string): { kind: keyof typeof PATRONS; nom: string; pantheon: string; vocations: string[]; spheres: string[] } | null {
	const [kind, nom] = ref.split(/:(.*)/s) as [keyof typeof PATRONS, string];
	const row = lists[PATRONS[kind]]?.find((r) => r.nom === nom);
	const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
	return row ? { kind, nom, pantheon: text(row.pantheon), vocations: list(row.vocations), spheres: list(row.spheres) } : null;
}

/* ---------- Prérequis ---------- */
export function prereq(deck: Deck, row: Row | undefined): string {
	if (deck === 'q') return text(row?.prerequis).replace(/^—$/, '');
	return /^\s*Pr[ée]requis\s*:\s*([^.]+)\./i.exec(text(row?.description))?.[1].trim() ?? '';
}
/** Rempli ou non par cet archétype ; null : il ne parle pas d'archétype. */
export function meets(need: string, a: Archetype): boolean | null {
	let rest = plain(need);
	if (!rest.includes('archetype')) return null;
	// Les noms longs d'abord : « Rejeton Titanesque » n'est pas un « Rejeton ».
	const named = [...ARCHETYPES].sort((x, y) => y.nom.length - x.nom.length).filter((x) => {
		const found = rest.includes(plain(x.nom));
		if (found) rest = rest.replaceAll(plain(x.nom), '');
		return found;
	});
	if (!named.length) return null;
	return /ou superieur/.test(plain(need)) ? a.rang >= Math.min(...named.map((x) => x.rang)) : named.includes(a);
}
/** Ce qu'il faut préciser pour cette Qualité. */
export function precision(row: Row | undefined): string {
	const d = text(row?.description);
	if (/Choisissez une Sph[èe]re|Dominion sur une Sph[èe]re/i.test(d)) return 'Sphère';
	if (/Choisissez une source de dommage/i.test(d)) return 'Source de dommage';
	if (/Choisissez une arme pr[ée]cise/i.test(d)) return 'Arme';
	if (/Choisissez un vecteur/i.test(d)) return 'Vecteur';
	return '';
}

/* ---------- Tirage ---------- */
function specify(lists: Lists, g: Draft, deck: Deck, p: Pick, random: Random) {
	if (p.prec || precision(rowOf(lists, deck, p.nom)) !== 'Sphère') return;
	const own = patronOf(lists, g.patron)?.spheres ?? [];
	p.prec = pick(own.length ? own : (lists.spheres ?? []).map((s) => text(s.nom)), random) ?? '';
}
/** Qualités que d'autres obligent à prendre (Régénération demande Vulnérabilité). */
function complete(lists: Lists, g: Draft) {
	const kept = g.q.filter((p) => p.auto !== 'dep');
	const needed = [
		...kept.map((p) => /(?:doivent|doit) (?:aussi )?prendre la Qualit[ée] ([^.—;,(]+)/i.exec(text(rowOf(lists, 'q', p.nom)?.description))?.[1]),
		...g.e.map((p) => /Qualit[ée] (.+)$/i.exec(prereq('e', rowOf(lists, 'e', p.nom)))?.[1])
	];
	const deps = g.q.filter((p) => p.auto === 'dep');
	for (const need of needed) {
		const nom = need?.trim();
		if (!nom || kept.some((p) => plain(p.nom) === plain(nom))) continue;
		// La précision déjà donnée (« feu ») reste.
		kept.push(deps.find((p) => plain(p.nom) === plain(nom)) ?? { nom: text(rowOf(lists, 'q', nom)?.nom) || nom, prec: '', lock: false, auto: 'dep' });
	}
	g.q = kept;
}
export function drawTalent(lists: Lists, g: Draft, random: Random = Math.random) {
	g.talent = pick(talentPool(lists, g).filter((t) => t.nom !== g.talent), random)?.nom ?? '';
}
export function talentPool(lists: Lists, g: Draft): { nom: string; vocation: string; row: Row }[] {
	const own = patronOf(lists, g.patron)?.vocations.map(plain);
	return (lists.talents ?? []).filter((t) => !own || own.includes(plain(t.vocation))).map((row) => ({ nom: text(row.nom), vocation: text(row.vocation), row }));
}
/** Relance ce qui n'est pas gardé. */
export function roll(lists: Lists, g: Draft, decks: Deck[] = ['q', 'e'], random: Random = Math.random) {
	const a = archOf(g);
	const books = booksOf(g);
	for (const deck of decks) {
		const kept = g[deck].filter((p) => p.lock || p.auto);
		g[deck] = kept;
		if (deck === 'e' && noEclats(a)) {
			g.e = [];
			continue;
		}
		const wanted = Math.max(0, Math.min(8, Math.floor(num(deck === 'q' ? g.nq : g.ne))));
		for (let n = kept.filter((p) => !p.auto).length; n < wanted; n++) {
			const pool = (lists[LIST[deck]] ?? []).filter(
				(r) => books.includes(text(r.livre)) && (!g.cat || r.category === g.cat) && !g[deck].some((p) => plain(p.nom) === plain(r.nom)) && (!g.prereq || meets(prereq(deck, r), a) !== false)
			);
			const row = pick(pool, random);
			if (!row) break;
			g[deck].push({ nom: text(row.nom), prec: '', lock: false, auto: '' });
		}
	}
	for (const p of g.q) specify(lists, g, 'q', p, random);
	for (const p of g.e) specify(lists, g, 'e', p, random);
	complete(lists, g);
}
/** Change d'archétype : ses Qualités d'office viennent, celles de l'ancien partent, le reste est relancé. */
export function setArchetype(lists: Lists, g: Draft, nom: string, random: Random = Math.random) {
	g.arch = nom;
	const a = archOf(g);
	g.q = g.q.filter((p) => p.auto !== 'arch');
	for (const x of given(lists, a).toReversed()) {
		g.q = g.q.filter((p) => plain(p.nom) !== plain(x.nom));
		g.q.unshift({ nom: x.nom, prec: '', lock: !x.optional, auto: 'arch' });
	}
	const plainOne = a.nom === 'Sbire';
	g.nq = plainOne ? '0' : num(g.nq) ? g.nq : '1';
	g.ne = plainOne || noEclats(a) ? '0' : num(g.ne) ? g.ne : '1';
	roll(lists, g, ['q', 'e'], random);
	if (wantsTalent(a)) drawTalent(lists, g, random);
	else g.talent = '';
}
export function addPick(lists: Lists, g: Draft, deck: Deck, nom: string, random: Random = Math.random) {
	g[deck].push({ nom, prec: '', lock: true, auto: '' });
	specify(lists, g, deck, g[deck].at(-1)!, random);
	complete(lists, g);
}
export function removePick(lists: Lists, g: Draft, deck: Deck, i: number) {
	g[deck] = g[deck].filter((_, n) => n !== i);
	complete(lists, g);
}

/* ---------- Résultat ---------- */
export interface Adjustment {
	key: string;
	from: string;
	defense: number;
	sante: number;
	/** Ne vaut que dans certains cas : pas appliqué d'office. */
	sometimes: boolean;
	text: string;
}
/** « +1 Défense » ou « -2 Santé » écrits dans les Qualités retenues. */
export function adjustments(lists: Lists, g: Draft): Adjustment[] {
	return g.q.flatMap((p) =>
		text(rowOf(lists, 'q', p.nom)?.description).split(/(?<=[.!?])\s+/).flatMap((sentence, i) => {
			const mods = { Défense: 0, Santé: 0 };
			for (const m of sentence.matchAll(/([+\-−])\s?(\d+)\s+(Défense|Santé)(?!\p{L})/gu)) mods[m[3] as keyof typeof mods] += (m[1] === '+' ? 1 : -1) * Number(m[2]);
			if (!mods.Défense && !mods.Santé) return [];
			const sometimes = /^(si|quand|lorsque|tant|pendant|s'il|une fois|chaque fois)\b/.test(plain(sentence));
			return [{ key: `${p.nom}|${i}`, from: p.nom, defense: mods.Défense, sante: mods.Santé, sometimes, text: sentence.trim() }];
		})
	);
}
export const applied = (g: Draft, x: Adjustment) => g.adj[x.key] ?? !x.sometimes;
export const modText = (x: Adjustment) => [x.defense && `Défense ${x.defense > 0 ? '+' : ''}${x.defense}`, x.sante && `Santé ${x.sante > 0 ? '+' : ''}${x.sante}`].filter(Boolean).join(', ');

export const defaultName = (lists: Lists, g: Draft) => {
	const patron = patronOf(lists, g.patron);
	return `${g.arch}${patron ? ` de ${patron.nom}` : ''}`;
};
/** Le PNJ que donnerait ce brouillon. */
export function build(lists: Lists, g: Draft): Partial<Pnj> & { nom: string } {
	const a = archOf(g);
	const patron = patronOf(lists, g.patron);
	const mods = adjustments(lists, g).filter((x) => applied(g, x));
	const name = (p: Pick) => (p.prec.trim() ? `${p.nom} (${p.prec.trim()})` : p.nom);
	const sum = (k: 'defense' | 'sante') => mods.reduce((n, x) => n + x[k], 0);
	return {
		nom: g.nom.trim() || defaultName(lists, g),
		role: [a.nom, patron?.nom].filter(Boolean).join(' · '),
		type: patron?.kind === 'titan' ? 'Créature' : 'À préciser',
		pantheon: patron?.pantheon ?? '',
		attitude: 'Hostile',
		motivations: g.drive.trim(),
		tags: ['adversaire'],
		antArch: a.nom,
		antNombre: num(g.nombre) > 1 ? `${Math.floor(num(g.nombre))}` : '',
		antDrive: g.drive.trim(),
		antPrim: `${a.prim}`,
		antPrimUse: g.primUse.trim(),
		antSec: `${a.sec}`,
		antSecUse: g.secUse.trim(),
		antDes: `${a.des}`,
		antSante: `${Math.max(1, a.sante + sum('sante'))}`,
		antDef: `${Math.max(0, a.def + sum('defense'))}`,
		antInit: `${a.init}`,
		antQual: [...g.q.map(name), ...(g.talent ? [g.talent] : [])],
		antEcl: g.e.map(name),
		antNotes: [
			a.extras && `${a.nom} (${a.ref}) : ${a.extras}`,
			g.talent && `Talent utilisé comme Qualité : ${g.talent}`,
			mods.length > 0 && `Ajustements appliqués : ${mods.map((x) => `${x.from} (${modText(x)})`).join(' ; ')}`,
			patron && `Patron : ${patron.nom}${patron.pantheon ? ` (${patron.pantheon})` : ''}`
		].filter(Boolean).join('\n')
	};
}
