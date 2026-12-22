import type { ScionData } from '#lib/data/scion-data.ts';
import { newId, type Sheet, type SpherePower } from './sheet.ts';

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
		const s = on && pantheon ? lists.spheres?.find((x) => x.pantheon === pantheon) : undefined;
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
export function spherePowers(d: Sheet, lists: Lists, name: string): { powers: PowerView[]; active: SpherePower; choice: boolean } {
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
	return { powers, active, choice };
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

/** Talents apportés par les Vocations (celles du personnage, puis celles de ses Guides) et par les Royaumes. */
export function linkedTalents(d: Sheet): { nom: string; group: string; from: string; section: string; surnat: boolean }[] {
	const own = d.vocations.flatMap((v) => (v.name ? v.talents.filter(Boolean).map((nom) => ({ nom, group: v.name, from: '', section: 'chemins-vocations', surnat: false })) : []));
	const guides = rows(d.guides).flatMap((g, i) => {
		const v = g.vocation as { name?: string; talents?: string[] } | undefined;
		return (v?.name ? (v.talents ?? []) : []).filter(Boolean).map((nom) => ({ nom, group: v!.name!, from: numbered('Guide', i, g.nom), section: 'guides', surnat: false }));
	});
	const royaumes = rows(d.royaumes).flatMap((r, i) =>
		r.talentType && r.talentGroupe && r.talentNom
			? [{ nom: str(r.talentNom), group: str(r.talentGroupe), from: numbered('Royaume', i, r.nom), section: 'royaumes', surnat: r.talentType === 'voie' }]
			: []
	);
	return [...own, ...guides, ...royaumes];
}
/** Dons apportés par les Royaumes. */
export const realmDons = (d: Sheet) =>
	rows(d.royaumes).flatMap((r, i) => (r.donSphere && r.donNom ? [{ nom: str(r.donNom), sphere: str(r.donSphere), from: numbered('Royaume', i, r.nom) }] : []));

/** Vocations du personnage et de ses Guides : elles ouvrent les Talents d'Échelle. */
export function knownVocations(d: Sheet): Set<string> {
	const guides = rows(d.guides).map((g) => (g.vocation as { name?: string } | undefined)?.name ?? '');
	return new Set([...d.vocations.map((v) => v.name), ...guides].filter(Boolean));
}
