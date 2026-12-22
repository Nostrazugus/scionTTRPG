import type { Row, ScionData } from '#lib/data/scion-data.ts';

/** Le Codex : 7 chapitres, leurs onglets, et pour chaque onglet comment lire ses entrées. */

export interface Link {
	label: string;
	/** Adresse « onglet/entrée », si la cible existe. */
	to?: string;
}
export interface Section {
	label: string;
	text?: string;
	links?: Link[];
	items?: { title: string; note?: string; text: string }[];
}
export interface Entry {
	/** « spheres/beaute » : son adresse dans le Codex. */
	id: string;
	tab: string;
	name: string;
	sub: string;
	ref: string;
	book: string;
	level: string;
	facts: { label: string; value: string }[];
	sections: Section[];
	/** Entrées d'autres onglets qui citent celle-ci : « Dons (4) », « Divinités (12) »… */
	citedBy: { tab: string; label: string; entries: Entry[] }[];
	filters: Record<string, string[]>;
	/** Tout le texte de l'entrée, pour la recherche. */
	text: string;
}
export interface Tab {
	id: string;
	label: string;
	group: string;
	entries: Entry[];
	filters: { key: string; label: string; options: string[] }[];
	hasLevels: boolean;
}
export interface Codex {
	groups: { id: string; label: string; tabs: Tab[] }[];
	tabs: Map<string, Tab>;
	entries: Map<string, Entry>;
	date: string;
}

const s = (v: unknown) => (typeof v === 'string' ? v : v === null || v === undefined ? '' : String(v));
const list = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
/** « Bêtes (Taureau) » → « Bêtes » */
const base = (v: string) => v.split(' (')[0].trim();

/* ---------- Description des onglets ---------- */

type LinkSpec = [field: string, label: string, target: string];
interface FilterSpec {
	key: string;
	label: string;
	get: (r: Row) => string[];
}
interface TabSpec {
	id: string;
	label: string;
	/** Liste(s) du fichier de données. */
	rows: (lists: ScionData['lists']) => Row[];
	name?: string;
	sub?: (r: Row) => string;
	/** Petites informations : coût, durée, portée… */
	facts?: [field: string, label: string][];
	/** Valeurs qui renvoient vers un autre onglet. */
	links?: LinkSpec[];
	texts?: [field: string, label: string][];
	extra?: (r: Row) => Section[];
	filters?: FilterSpec[];
}

const from = (key: string) => (l: ScionData['lists']) => l[key] ?? [];
const joined = (...fields: string[]) => (r: Row) => fields.map((f) => s(r[f])).filter(Boolean).join(' · ');
const by = (key: string, label: string): FilterSpec => ({ key, label, get: (r) => [s(r[key])] });
const byEach = (key: string, label: string): FilterSpec => ({ key, label, get: (r) => list(r[key]).map(base) });
const DESC: [string, string] = ['description', ''];
const COST: [string, string] = ['cout', 'Coût'];

const info = (id: string, label: string, key = id): TabSpec => ({
	id, label, rows: from(key), sub: joined('category'), texts: [DESC], filters: [by('category', 'Catégorie')]
});
const rule = (id: string, label: string, detail: string, key = id): TabSpec => ({
	id, label, rows: from(key), sub: joined('category', 'detail'), facts: [['detail', detail]], texts: [DESC], filters: [by('category', 'Catégorie')]
});

/** Réunit les lignes d'un même titre en une seule entrée. */
function grouped(rows: Row[], titleKey: string, item: (r: Row) => { title: string; note?: string; text: string }): Row[] {
	const out = new Map<string, Row & { items: unknown[]; refs: Set<string> }>();
	for (const r of rows) {
		const title = s(r[titleKey]);
		const g = out.get(title) ?? { nom: title, items: [], refs: new Set<string>() };
		g.items.push(item(r));
		if (r.ref) g.refs.add(s(r.ref));
		out.set(title, g);
	}
	return [...out.values()].map((g) => ({ nom: g.nom, items: g.items, ref: [...g.refs].join(', ') }));
}
const items = (label: string) => (r: Row): Section[] => [{ label, items: r.items as Section['items'] }];

const TALENT_FACTS: [string, string][] = [['niveau', 'Niveau'], COST, ['competenceTalentueuse', 'Compétence Talentueuse'], ['chocVolonte', 'Choc de Volonté']];

const GROUPS: { id: string; label: string; tabs: TabSpec[] }[] = [
	{
		id: 'origine', label: 'Origine Divine', tabs: [
			{ id: 'pantheons', label: 'Panthéons', rows: from('pantheons'), sub: joined('region'), facts: [['region', 'Région'], ['vertu1', 'Vertu'], ['vertu2', 'Vertu'], ['competence1', 'Compétence'], ['competence2', 'Compétence']], links: [['sphere', 'Sphère de Panthéon', 'spheres']] },
			{ id: 'divinites', label: 'Divinités', rows: from('divinites'), sub: joined('pantheon', 'titre'), texts: [['titre', '']], links: [['pantheon', 'Panthéon', 'pantheons'], ['vocations', 'Vocations', 'vocations'], ['spheres', 'Sphères', 'spheres']], filters: [by('pantheon', 'Panthéon'), byEach('vocations', 'Vocation'), byEach('spheres', 'Sphère')] },
			{ id: 'titans', label: 'Titans', rows: from('titans'), sub: joined('pantheon', 'titre'), texts: [['titre', '']], links: [['pantheon', 'Panthéon', 'pantheons'], ['vocations', 'Vocations', 'vocations'], ['spheres', 'Sphères', 'spheres']], filters: [by('pantheon', 'Panthéon'), byEach('vocations', 'Vocation'), byEach('spheres', 'Sphère')] }
		]
	},
	{
		id: 'pouvoirs', label: 'Pouvoirs Divins', tabs: [
			{ id: 'vocations', label: 'Vocations', rows: from('vocations'), sub: (r) => kinds(r).join(' · '), texts: [['motsCles', 'Mots-clés']], filters: [{ key: 'type', label: 'Type', get: kinds }] },
			{ id: 'talents', label: 'Talents', rows: from('talents'), sub: joined('vocation', 'niveau'), facts: TALENT_FACTS, texts: [DESC], links: [['vocation', 'Vocation', 'vocations']], filters: [by('vocation', 'Vocation'), by('niveau', 'Niveau')] },
			{ id: 'surnat', label: 'Talents Surnaturels', rows: from('talentsSurnat'), sub: joined('voie', 'niveau'), facts: [['voie', 'Voie Surnaturelle'], ...TALENT_FACTS], texts: [DESC], filters: [by('voie', 'Voie'), by('niveau', 'Niveau')] },
			{ id: 'spheres', label: 'Sphères', rows: from('spheres'), sub: (r) => s(r.pantheon) || 'Générique', texts: [['theme', 'Thème'], DESC, ['pouvoirInne', 'Pouvoir inné'], ['pouvoirConscient', 'Pouvoir conscient'], ['epicentre', 'Épicentre']], links: [['pantheon', 'Panthéon', 'pantheons']], filters: [{ key: 'origine', label: 'Origine', get: (r) => [r.pantheon ? 'Sphères de Panthéon' : 'Sphères génériques'] }] },
			{ id: 'dominion', label: 'Dominion', rows: from('dominion'), name: 'sphere', links: [['sphere', 'Sphère', 'spheres']], extra: (r) => [
				{ label: 'Miracles Anodins', items: list(r.miracles).map((m) => ({ title: '', text: m })) },
				{ label: 'Succès Catastrophique', text: s(r.succesCatastrophique) },
				{ label: 'Échec Mortel', text: s(r.echecMortel) },
				{ label: 'Cascades', items: ((r.cascades as Row[]) ?? []).map((c) => ({ title: s(c.nom), note: s(c.cout), text: s(c.description) })) }
			] },
			{ id: 'dons', label: 'Dons', rows: from('dons'), sub: joined('sphere', 'niveau'), facts: [['niveau', 'Niveau'], COST, ['duree', 'Durée'], ['cible', 'Cible'], ['distance', 'Distance'], ['action', 'Action'], ['chocVolonte', 'Choc de Volonté'], ['corrompu', 'Corrompu']], texts: [DESC], links: [['sphere', 'Sphère', 'spheres']], filters: [by('sphere', 'Sphère'), by('niveau', 'Niveau')] },
			{ id: 'miracles', label: 'Miracles', rows: from('miracles'), sub: joined('type'), facts: [['type', 'Type'], ['cout', 'Coût / Déclencheur']], texts: [['effet', '']], filters: [by('type', 'Type')] }
		]
	},
	{
		id: 'heritier', label: 'Héritier Draconique', tabs: [
			{ id: 'envolees', label: 'Envolées', rows: from('envolees'), facts: [['chiffre', 'Chiffre'], ['defection', 'Défection'], ['competence1', 'Compétence'], ['competence2', 'Compétence']], links: [['magieSignature', 'Magie de Signature', 'drakemagic']] },
			{ id: 'dragons', label: 'Dragons', rows: from('dragons'), sub: joined('envolee', 'titre'), texts: [['titre', '']], links: [['envolee', 'Envolée', 'envolees'], ['vocations', 'Vocations', 'vocations'], ['magies', 'Magies Draconiques', 'drakemagic']], filters: [by('envolee', 'Envolée'), byEach('vocations', 'Vocation'), byEach('magies', 'Magie')] },
			{ id: 'talentsdraconiques', label: 'Talents Draconiques', rows: from('talentsDraconiques'), sub: joined('vocation'), texts: [DESC], links: [['vocation', 'Vocation', 'vocations']] },
			{ id: 'incantations', label: 'Incantations Draconiques', rows: from('drakeincantations'), name: 'envolee', texts: [DESC], links: [['envolee', 'Envolée', 'envolees']] },
			{ id: 'drakemagic', label: 'Magies Draconiques', rows: from('drakemagic'), sub: joined('envolee'), texts: [DESC], links: [['envolee', 'Envolée', 'envolees']] },
			{ id: 'sorts', label: 'Sorts Draconiques', rows: from('drakespells'), sub: joined('magie'), facts: [COST, ['duree', 'Durée'], ['cible', 'Cible']], texts: [DESC], links: [['magie', 'Magie Draconique', 'drakemagic']], filters: [by('magie', 'Magie')] },
			{ id: 'transformations', label: 'Transformations', rows: from('transformations'), sub: joined('cout'), facts: [COST, ['talentueuse', 'Compétence Talentueuse']], texts: [DESC, ['transformation', 'Transformation']] }
		]
	},
	{
		id: 'sorcellerie', label: 'Sorcellerie', tabs: [
			{ id: 'domaines', label: 'Domaines', rows: from('domaines'), texts: [['charmes', 'Charmes'], ['description', 'Origines']], extra: (r) => [{ label: 'Technique inhérente', items: r.techInherenteNom ? [{ title: s(r.techInherenteNom), text: s(r.techInherenteEffet) }] : [] }] },
			{ id: 'techniques', label: 'Techniques', rows: from('techniques'), sub: joined('domaine'), facts: [['jetCompetence', 'Jet de Compétence'], COST, ['duree', 'Durée'], ['cible', 'Cible'], ['portee', 'Portée']], texts: [DESC], links: [['domaine', 'Domaine', 'domaines']], filters: [by('domaine', 'Domaine')] }
		]
	},
	{
		id: 'privileges', label: 'Privilèges', tabs: [
			{ ...info('reliques', 'Reliques'), rows: (l) => (l.reliques ?? []).filter((r) => r.kind === 'info') },
			{ id: 'creationreliques', label: 'Création Reliques', rows: (l) => grouped((l.reliques ?? []).filter((r) => r.kind === 'points'), 'category', (r) => ({ title: s(r.cout), text: s(r.description) })), extra: items('') },
			info('disciples', 'Disciples'),
			{ id: 'disciplestag', label: 'Étiquettes Disciples', rows: from('disciplesTag'), texts: [DESC] },
			info('creatures', 'Créatures'),
			info('guides', 'Guides'),
			info('sectes', 'Sectes'),
			info('sanctuaires', 'Sanctuaires'),
			{ id: 'mutations', label: 'Mutations', rows: from('mutations'), name: 'vocation', texts: [DESC, ['aubaine', 'Aubaine'], ['fleau', 'Fléau']], links: [['vocation', 'Vocation', 'vocations']] },
			{ id: 'mutationpoints', label: 'Points de Mutation', rows: from('mutationpoints'), sub: joined('detail'), facts: [['detail', 'Coût']], texts: [DESC] },
			{ id: 'royaumes', label: 'Royaumes', rows: (l) => [
				...grouped(l.royaumes ?? [], 'type', (r) => ({ title: s(r.usage), text: s(r.description) })),
				...(l.royaumePoints ?? []).map((r) => ({ nom: `Points de Royaume : ${s(r.type)}`, ref: r.ref, description: r.description }))
			], texts: [DESC], extra: (r) => (r.items ? items('')(r) : []) }
		]
	},
	{
		id: 'ennemis', label: 'Pouvoirs Ennemis', tabs: [
			{ id: 'qualites', label: 'Qualités', rows: from('qualites'), sub: joined('category'), facts: [['prerequis', 'Prérequis']], texts: [DESC], filters: [by('category', 'Catégorie')] },
			{ id: 'eclats', label: 'Éclats', rows: from('eclats'), sub: joined('category'), facts: [COST, ['duree', 'Durée'], ['cible', 'Cible'], ['distance', 'Distance'], ['action', 'Action'], ['recharge', 'Recharge']], texts: [DESC], filters: [by('category', 'Catégorie')] }
		]
	},
	{
		id: 'regles', label: 'Règles', tabs: [
			{ id: 'mecades', label: 'Mécanique des Dés', rows: from('mecades'), texts: [DESC] },
			rule('momentum', 'Momentum', 'Déclencheur / Coût'),
			{ id: 'echelle', label: 'Échelle', rows: from('echelle'), sub: (r) => (r.niveau === null ? '' : `Échelle ${s(r.niveau)}`), facts: [['niveau', 'Niveau'], ['durabilite', 'Durabilité'], ['meneur', 'Meneur'], ['mental', 'Mental'], ['puissance', 'Puissance (physique)'], ['force', 'Force (destructrice)'], ['taille', 'Taille'], ['vitesse', 'Vitesse'], ['bonusNarratif', 'Bonus narratif (multiplicateur)'], ['bonusDramatique', 'Bonus dramatique (Amélioration)']], texts: [['exemple', 'Exemple en jeu']] },
			rule('legende', 'Légende', 'Coût / Condition'),
			rule('conscience', 'Conscience', 'Coût / Condition'),
			rule('xp', "Points d'XP", 'Coût / Gain'),
			rule('desdivins', 'Dés Divins', 'Déclencheur / Coût'),
			rule('collateraux', 'Dommages Collatéraux', 'Déclencheur / Coût'),
			rule('cascadescombat', 'Cascades de Combat', 'Coût'),
			{ id: 'armes', label: 'Armes', rows: from('armes'), sub: (r) => `Coût ${s(r.cout)}`, facts: [COST], texts: [DESC] },
			{ id: 'armures', label: 'Armures', rows: from('armures'), sub: (r) => `Coût ${s(r.cout)}`, facts: [COST], texts: [DESC] }
		]
	}
];

function kinds(r: Row): string[] {
	return [r.heros && 'Héros', r.mythos && 'Mythos', r.dragon && 'Dragon', r.antagoniste && 'Antagoniste'].filter((x): x is string => !!x);
}

/* ---------- Livres ---------- */

/** Le Sheet cite parfois le même livre sous plusieurs noms : un seul choix dans le filtre. */
const BOOKS: Record<string, string> = {
	"Player's Guide": "Scion Player's Guide",
	'Scion Players Guide': "Scion Player's Guide",
	'Scion Once and Future': 'Once and Future',
	'Scion Masks of the Mythos': 'Masks of the Mythos',
	'Scion Mythic Shards': 'Mythic Shards'
};
function bookOf(ref: string): string {
	const name = ref.split(' - ')[0].trim();
	return BOOKS[name] ?? name;
}

/** Du plus accessible au plus puissant ; le reste suit par ordre alphabétique. */
const LEVELS = ['Effet de Voie', 'Denizen', 'Héroïque', 'Héros', 'Immortel'];
export const levelRank = (l: string) => (LEVELS.includes(l) ? LEVELS.indexOf(l) : LEVELS.length);

export function slug(v: string): string {
	return v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/* ---------- Construction ---------- */

export function buildCodex(data: ScionData): Codex {
	const tabs = new Map<string, Tab>();
	const entries = new Map<string, Entry>();
	const byName = new Map<string, Entry>();
	const sources: { entry: Entry; row: Row; links: LinkSpec[] }[] = [];

	const groups = GROUPS.map((g) => ({
		id: g.id,
		label: g.label,
		tabs: g.tabs.map((spec) => {
			const rows = spec.rows(data.lists);
			const nameOf = (r: Row) => s(r[spec.name ?? 'nom']);
			const count = new Map<string, number>();
			for (const r of rows) count.set(slug(nameOf(r)), (count.get(slug(nameOf(r))) ?? 0) + 1);

			const tab: Tab = { id: spec.id, label: spec.label, group: g.id, entries: [], filters: [], hasLevels: rows.some((r) => !!r.niveau && typeof r.niveau === 'string') };
			for (const r of rows) {
				const row = 'competenceTalentueuse' in r && typeof r.competenceTalentueuse === 'boolean' ? { ...r, talentueuse: r.competenceTalentueuse ? 'Oui' : '' } : r;
				const sub = spec.sub?.(row) ?? '';
				// Deux entrées du même nom : leur adresse est précisée (« critique-empoignade »), pas numérotée au hasard.
				let id = `${spec.id}/${slug(nameOf(row))}`;
				if (count.get(slug(nameOf(row)))! > 1 && sub) id += `-${slug(sub)}`;
				for (let n = 2, first = id; entries.has(id); n++) id = `${first}-${n}`;

				const entry: Entry = {
					id, tab: spec.id, name: nameOf(row), sub, ref: s(row.ref), book: bookOf(s(row.ref)), level: s(row.niveau),
					facts: (spec.facts ?? []).map(([f, label]) => ({ label, value: s(row[f]) })).filter((f) => f.value),
					sections: [
						...(spec.texts ?? []).map(([f, label]) => ({ label, text: s(row[f]) })),
						...(spec.extra?.(row) ?? [])
					].filter((x) => x.text || ('items' in x && x.items?.length)),
					citedBy: [], filters: {}, text: ''
				};
				for (const f of spec.filters ?? []) entry.filters[f.key] = f.get(row).filter(Boolean);
				if (entry.book) entry.filters.livre = [entry.book];
				tab.entries.push(entry);
				entries.set(id, entry);
				if (!byName.has(`${spec.id}/${entry.name}`)) byName.set(`${spec.id}/${entry.name}`, entry);
				sources.push({ entry, row, links: spec.links ?? [] });
			}

			for (const { key, label } of [...(spec.filters ?? []), { key: 'livre', label: 'Livre' }]) {
				const options = [...new Set(tab.entries.flatMap((e) => e.filters[key] ?? []))];
				if (options.length < 2) continue;
				options.sort((a, b) => (key === 'niveau' ? levelRank(a) - levelRank(b) : 0) || a.localeCompare(b, 'fr'));
				tab.filters.push({ key, label, options });
			}
			tabs.set(spec.id, tab);
			return tab;
		})
	}));

	// Renvois, dans les deux sens : « Sphère : Beauté » sur le Don, « Dons (4) » sur la Sphère.
	for (const { entry, row, links } of sources) {
		const linkSections: Section[] = [];
		for (const [field, label, target] of links) {
			const values = (Array.isArray(row[field]) ? list(row[field]) : [s(row[field])]).filter(Boolean);
			if (!values.length) continue;
			linkSections.push({
				label,
				links: values.map((v) => {
					const hit = byName.get(`${target}/${v}`) ?? byName.get(`${target}/${base(v)}`);
					if (!hit) return { label: v };
					const group = hit.citedBy.find((c) => c.tab === entry.tab);
					if (!group) hit.citedBy.push({ tab: entry.tab, label: tabs.get(entry.tab)!.label, entries: [entry] });
					else if (!group.entries.includes(entry)) group.entries.push(entry);
					return { label: v, to: hit.id };
				})
			});
		}
		entry.sections = [...linkSections, ...entry.sections];
		entry.text = [
			entry.name, entry.sub, entry.ref,
			...entry.facts.map((f) => f.value),
			...entry.sections.flatMap((x) => [x.text ?? '', ...(x.links ?? []).map((l) => l.label), ...(x.items ?? []).flatMap((i) => [i.title, i.note ?? '', i.text])])
		].filter(Boolean).join('\n');
	}

	return { groups, tabs, entries, date: data.meta.date };
}
