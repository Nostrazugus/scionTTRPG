import { pantheonsOf } from '#lib/codex/catalog.ts';
import type { ScionData } from '#lib/data/scion-data.ts';
import { openTalentSlots } from './rules.ts';
import { newId, type Sheet, type SpherePower, type Vocation } from './sheet.ts';

/** Ce que la fiche déduit pour les Pouvoirs : d'où viennent les Sphères, quel pouvoir est actif, les Dominions. */

type Lists = ScionData['lists'];
export const str = (v: unknown) => (v === null || v === undefined || v === '—' || v === '-' ? '' : String(v));
export const byText = (a: string, b: string) => a.localeCompare(b, 'fr');
const rows = (v: unknown) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object') as Record<string, unknown>[];
/** Une ligne d'une liste de choix ; avec un `text`, la liste s'ouvre en grand et montre les descriptions. */
export interface Option {
	value: string;
	label?: string;
	disabled?: boolean;
	facts?: string;
	text?: string;
}
/** Entrée du Codex à choisir : niveau, coût, durée, et sa description. */
export const codexOption = (row: Record<string, unknown> | undefined, more: Partial<Option> = {}): Option => ({
	value: str(row?.nom),
	facts: [str(row?.niveau), str(row?.cout) && `Coût : ${str(row?.cout)}`, str(row?.duree) && `Durée : ${str(row?.duree)}`].filter(Boolean).join(' · '),
	text: str(row?.description),
	...more
});
/** Privilège numéroté, comme dans ses onglets : « Relique 2 · Mjöllnir ». */
export const numbered = (kind: string, i: number, name: unknown) => `${kind} ${i + 1}${name ? ` · ${name}` : ''}`;

export interface SphereSource {
	label: string;
	theme: string;
	/** Onglet où la retrouver. */
	section: string;
}
export interface SphereItem {
	key: string;
	name: string;
	kind: 'locked' | 'privilege' | 'manual';
	sources: SphereSource[];
	/** Place dans d.spheres, pour une Sphère ajoutée à la main. */
	index: number;
}

const PRIVILEGES = [
	{ key: 'reliques', label: 'Relique' },
	{ key: 'guides', label: 'Guide' },
	{ key: 'sanctuaires', label: 'Sanctuaire' },
	{ key: 'royaumes', label: 'Royaume' }
];

/** Sphères apportées par les Privilèges, avec leur thème. */
function privilegeSpheres(d: Sheet): (SphereSource & { name: string })[] {
	return PRIVILEGES.flatMap(({ key, label }) =>
		rows(d[key]).flatMap((p, i) => {
			const own = (key === 'royaumes' ? [p.sphere] : Array.isArray(p.spheres) ? p.spheres : []) as (string | { name?: string; theme?: string } | null)[];
			return own.flatMap((s) => {
				const name = typeof s === 'string' ? s : (s?.name ?? '');
				const theme = typeof s === 'string' ? (key === 'reliques' ? str(p.theme) : '') : (s?.theme ?? '');
				return name ? [{ name, theme, label: numbered(label, i, p.nom), section: key }] : [];
			});
		})
	);
}

/** Toutes les Sphères du personnage : Panthéons, puis Privilèges, puis celles ajoutées à la main. */
export function sphereItems(d: Sheet, lists: Lists): SphereItem[] {
	const items: SphereItem[] = [];
	const has = (name: string) => items.some((i) => i.name === name);
	const lineages: [on: boolean, pantheon: string, label: string][] = [
		[d.ichorDivin, d.divinitePantheon, 'Panthéon Divin'],
		[d.titanide, d.titanPantheon, 'Panthéon du Titan'],
		[d.conscienceMythos, 'Mythos', 'Panthéon Mythos']
	];
	for (const [on, pantheon, label] of lineages) {
		const s = on && pantheon ? lists.spheres?.find((x) => pantheonsOf(x.pantheon).includes(pantheon)) : undefined;
		if (s && !has(str(s.nom)))
			items.push({ key: `p-${s.nom}`, name: str(s.nom), kind: 'locked', index: -1, sources: [{ label: `${label} · ${pantheon}`, theme: str(s.theme), section: '' }] });
	}
	for (const { name, ...source } of privilegeSpheres(d)) {
		const known = items.find((i) => i.name === name);
		if (!known) items.push({ key: `v-${name}`, name, kind: 'privilege', index: -1, sources: [source] });
		else if (known.kind === 'privilege') known.sources.push(source);
	}
	d.spheres.forEach((s, index) => items.push({ key: `m-${index}`, name: s.name, kind: 'manual', index, sources: [] }));
	return items;
}

/** Sphères qu'on peut choisir librement, les Denizens à la fin. */
export function freeSpheres(lists: Lists): Option[] {
	const names = (lists.spheres ?? []).filter((s) => !s.pantheon).map((s) => String(s.nom)).sort(byText);
	const denizen = (n: string) => n.startsWith('Denizen');
	return [...names.filter((n) => !denizen(n)), ...names.filter(denizen)].map((nom) => codexOption(lists.spheres?.find((s) => s.nom === nom)));
}
/** Vocations, avec leurs mots-clés. */
export const vocationOptions = (lists: Lists): Option[] =>
	[...new Set((lists.talents ?? []).map((t) => str(t.vocation)).filter(Boolean))].sort(byText).map((value) => ({ value, text: str(lists.vocations?.find((v) => v.nom === value)?.motsCles) }));

export interface PowerView {
	id: SpherePower;
	label: string;
	text: string;
}
/** Pouvoirs d'une Sphère et celui qui est actif. Un seul pouvoir possible : rien à choisir. */
export function spherePowers(d: Sheet, lists: Lists, name: string): { powers: PowerView[]; active: SpherePower; actives: PowerView[]; choice: boolean } {
	const s = lists.spheres?.find((x) => x.nom === name);
	const all: PowerView[] = [
		{ id: 'inne', label: 'Pouvoir Inné', text: str(s?.pouvoirInne) },
		{ id: 'epicentre', label: 'Épicentre', text: str(s?.epicentre) },
		{ id: 'conscient', label: 'Pouvoir Conscient', text: str(s?.pouvoirConscient) }
	];
	// Le Pouvoir Conscient demande la Conscience du Mythos, sauf pour la Sphère qui n'a que lui.
	const powers = all.filter((p) => p.text && (p.id !== 'conscient' || d.conscienceMythos || !all[0].text));
	const choice = powers.length > 1 && !s?.pantheon && !name.startsWith('Denizen');
	const wanted = d.sphereActivePower[name];
	const active = choice && powers.some((p) => p.id === wanted) ? wanted : (powers[0]?.id ?? 'inne');
	// Le second pouvoir, débloqué avec de l'XP, s'ajoute au premier.
	const both = choice && d.spheresDeuxPouvoirs.includes(name);
	const actives = powers.filter((p) => p.id === active || (both && p.id !== 'conscient'));
	return { powers, active, actives, choice: choice && actives.length < powers.length };
}

const chosen = (dons: unknown) => rows(dons).filter((x) => x.nom).length;
/** Dons choisis dans les Sphères du personnage, et Sphères quittées dont les Dons sont gardés de côté. */
export function countDons(d: Sheet, names: Set<string>) {
	const all = Object.entries(d.sphereDons).map(([name, dons]) => ({ name, count: chosen(dons), kept: !names.has(name) }));
	return { total: all.reduce((n, s) => n + (s.kept ? 0 : s.count), 0), kept: all.filter((s) => s.kept && s.count).map((s) => s.name) };
}

/** Sphères qu'on peut élever en Dominion. */
export function dominionChoices(d: Sheet, lists: Lists): string[] {
	const names = new Set(sphereItems(d, lists).map((i) => i.name));
	return [...names]
		.filter((n) => n && n !== 'Magie' && !n.startsWith('Denizen') && !d.dominionSpheres[n]?.active)
		.filter((n) => !lists.spheres?.find((s) => s.nom === n)?.pantheon && lists.dominion?.some((x) => x.sphere === n))
		.sort(byText);
}
/** Un Dominion apporte ses Cascades à la fiche ; elles repartent avec lui. */
export function addDominion(d: Sheet, lists: Lists, name: string) {
	const data = lists.dominion?.find((x) => x.sphere === name);
	const cascadeRefs = rows(data?.cascades).map((c) => {
		const id = newId('casc');
		d.cascades.push({ id, nom: str(c.nom), type: '', cout: str(c.cout), effet: str(c.description) });
		return id;
	});
	d.dominionSpheres[name] = { ...d.dominionSpheres[name], active: true, cascadeRefs };
}
export function removeDominion(d: Sheet, name: string) {
	const refs = d.dominionSpheres[name]?.cascadeRefs ?? [];
	d.cascades = d.cascades.filter((c) => !refs.includes(c.id));
	d.dominionSpheres[name] = { ...d.dominionSpheres[name], active: false, cascadeRefs: [null, null, null, null] };
}
export const dominionOf = (d: Sheet, cascadeId: string) =>
	Object.keys(d.dominionSpheres).find((n) => d.dominionSpheres[n]?.active && d.dominionSpheres[n].cascadeRefs?.includes(cascadeId));

/** Tous les Thèmes du personnage, chacun avec ses sources : la matière des Miracles. */
export function themes(d: Sheet, lists: Lists): { theme: string; sources: { label: string; section: string }[] }[] {
	const out = new Map<string, { label: string; section: string }[]>();
	const add = (theme: string, label: string, section: string) => {
		if (theme) out.set(theme, [...(out.get(theme) ?? []), { label, section }]);
	};
	for (const item of sphereItems(d, lists)) if (item.kind === 'locked') add(item.sources[0].theme, item.name, 'sphere-dons');
	d.spheres.forEach((s) => add(s.theme, s.name || 'Sphère', 'sphere-dons'));
	privilegeSpheres(d).forEach((s) => add(s.theme, s.name, 'sphere-dons'));
	rows(d.mutations).forEach((m) => add(str(m.theme), str(m.nom) || 'Mutation', 'mutations'));
	return [...out].map(([theme, sources]) => ({ theme, sources }));
}

/** Un Talent Immortel de cette Vocation prend deux emplacements. */
export const immortalOf = (lists: Lists, vocation: string) => (nom: string) => !!lists.talents?.some((t) => t.vocation === vocation && t.nom === nom && t.niveau === 'Immortel');
/** Talents des emplacements ouverts d'une Vocation. */
export const openTalents = (v: Vocation, lists: Lists) => (v.name ? openTalentSlots(v, immortalOf(lists, v.name)).map((i) => v.talents[i]).filter(Boolean) : []);

/** Talents apportés par les Vocations (celles du personnage, puis celles de ses Guides), par l'XP et par les Royaumes. */
export function linkedTalents(d: Sheet, lists: Lists): { nom: string; group: string; from: string; section: string; surnat: boolean }[] {
	const own = d.vocations.flatMap((v) => openTalents(v, lists).map((nom) => ({ nom, group: v.name, from: '', section: 'chemins-vocations', surnat: false })));
	const guides = d.guides.flatMap((g, i) => openTalents(g.vocation, lists).map((nom) => ({ nom, group: g.vocation.name, from: numbered('Guide', i, g.nom), section: 'guides', surnat: false })));
	const royaumes = rows(d.royaumes).flatMap((r, i) =>
		r.talentType && r.talentGroupe && r.talentNom
			? [{ nom: str(r.talentNom), group: str(r.talentGroupe), from: numbered('Royaume', i, r.nom), section: 'royaumes', surnat: r.talentType === 'voie' }]
			: []
	);
	const bought = d.talentsAchetes.map((t) => ({ nom: t.nom, group: t.vocation, from: '', section: 'achat', surnat: false }));
	return [...own, ...bought, ...guides, ...royaumes];
}
/** Dons apportés par les Royaumes. */
export const realmDons = (d: Sheet) =>
	rows(d.royaumes).flatMap((r, i) => (r.donSphere && r.donNom ? [{ nom: str(r.donNom), sphere: str(r.donSphere), from: numbered('Royaume', i, r.nom) }] : []));

/** Vocations du personnage et de ses Guides : elles ouvrent les Talents d'Échelle. */
export function knownVocations(d: Sheet): Set<string> {
	const guides = rows(d.guides).map((g) => (g.vocation as { name?: string } | undefined)?.name ?? '');
	return new Set([...d.vocations.map((v) => v.name), ...guides].filter(Boolean));
}

/** Ce qui désigne un pouvoir sur la fiche, d'une visite à l'autre. */
export const powerKey = (kind: string, group: string, name: string) => `${kind}|${group}|${name}`;
export interface Power {
	key: string;
	name: string;
	/** « Don · Ciel · 1 Légende ». */
	note: string;
	texts: string[];
}
/** Tous les pouvoirs du personnage qui portent une étoile dans ses onglets. */
export function allPowers(d: Sheet, lists: Lists): Power[] {
	const out = new Map<string, Power>();
	const add = (kind: string, group: string, name: string, row: Record<string, unknown> | undefined, texts: unknown[] = [row?.description]) => {
		const key = powerKey(kind, group, name);
		if (name && !out.has(key)) out.set(key, { key, name, note: [kind, group, str(row?.cout)].filter(Boolean).join(' · '), texts: texts.map(str).filter(Boolean) });
	};
	const find = (list: string, name: string, by?: string, group?: string) => lists[list]?.find((r) => r.nom === name && (!by || r[by] === group));
	for (const t of [...linkedTalents(d, lists), ...d.talentsSurnatAjoutes.map((t) => ({ nom: t.nom, group: t.voie, surnat: true }))])
		add('Talent', t.group, t.nom, t.surnat ? find('talentsSurnat', t.nom, 'voie', t.group) : find('talents', t.nom, 'vocation', t.group));
	const vocations = knownVocations(d);
	for (const { nom } of d.heritierDraconique ? d.talentsEchelle : []) {
		const row = lists.talentsDraconiques?.find((r) => r.nom === nom && vocations.has(str(r.vocation)));
		add('Talent d’Échelle', str(row?.vocation), nom, row);
	}
	for (const { name } of sphereItems(d, lists)) {
		if (!name) continue;
		const view = spherePowers(d, lists, name);
		for (const active of view.actives) add('Sphère', name, active.label, undefined, [active.text]);
		for (const { nom } of d.sphereDons[name] ?? []) add('Don', name, nom, find('dons', nom, 'sphere', name));
	}
	for (const r of realmDons(d)) add('Don', r.sphere, r.nom, find('dons', r.nom, 'sphere', r.sphere));
	for (const m of d.miraclesPersonnels) add('Miracle', '', m.nom, { cout: find('miracles', m.type)?.cout }, [m.effet]);
	if (d.heritierDraconique) {
		const signature = str(lists.envolees?.find((e) => e.nom === d.envolee)?.magieSignature);
		for (const m of [{ nom: signature, sorts: d.magieSignatureSorts }, ...d.magiesDraconiques]) for (const { nom } of m.sorts) add('Sort', m.nom, nom, find('drakespells', nom, 'magie', m.nom));
		for (const { nom } of d.transformationsDraconiques) {
			const row = find('transformations', nom);
			add('Transformation', '', nom, row, [row?.description, row?.transformation]);
		}
	}
	for (const { name } of d.domainesChoisis) {
		const row = find('domaines', name);
		add('Domaine', '', name, row, [str(row?.techInherenteNom) && `Technique Inhérente : ${str(row?.techInherenteNom)}`, row?.techInherenteEffet, row?.charmes]);
	}
	for (const t of d.techniquesChoisies) add('Technique', t.domaine, t.nom, find('techniques', t.nom, 'domaine', t.domaine));
	return [...out.values()];
}
