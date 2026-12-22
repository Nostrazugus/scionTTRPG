/**
 * Fabrique static/data/scion-data.json à partir du Google Sheet « Data Scion » : la seule source
 * du Codex, de la fiche et du Registre dans la nouvelle version.
 *
 *   node scripts/data-scion.mjs                lit le Sheet en ligne
 *   node scripts/data-scion.mjs classeur.xlsx  lit un classeur téléchargé
 *
 * Le classeur entier est lu au format Excel, et non onglet par onglet comme le fait l'ancien site :
 * l'autre lecture de Google vide les cellules de texte des colonnes surtout numériques (« Varie »
 * parmi des coûts chiffrés) et renvoie le premier onglet quand un nom d'onglet n'existe pas.
 *
 * En cas de doute (onglet ou colonne disparus, onglet vidé), le script s'arrête sans rien écrire :
 * le dernier fichier valable reste en place.
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import readXlsx from 'read-excel-file/node';

const SHEET_ID = '1n5erL3ZFH5LtyVcD11EyndUFvQ_KWc78h-_NmVPnaxM';
const OUT = new URL('../static/data/', import.meta.url);

/* ---------- Lecture ---------- */

async function loadWorkbook(file) {
	if (file) return readFile(file);
	const res = await fetch(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=xlsx`, {
		signal: AbortSignal.timeout(60_000)
	});
	const type = res.headers.get('content-type') ?? '';
	if (!res.ok || !type.includes('spreadsheetml')) {
		throw new Error(`Google n'a pas renvoyé le classeur (${res.status}, ${type}). Est-il toujours partagé par lien ?`);
	}
	return Buffer.from(await res.arrayBuffer());
}

const text = (v) => (v === null || v === undefined ? '' : String(v).trim());
const yes = (v) => v === true || ['true', 'vrai', '1', 'oui', 'yes'].includes(text(v).toLowerCase());
const filled = (values) => values.map(text).filter(Boolean);

/** Lignes d'un onglet sous forme d'objets {colonne: valeur}, lignes vides retirées. */
function makeReader(sheets) {
	const byName = new Map(sheets.map((s) => [s.sheet.trim(), s.data]));
	return (name, columns) => {
		const data = byName.get(name);
		if (!data?.length) throw new Error(`Onglet « ${name} » introuvable ou vide.`);
		const headers = data[0].map(text);
		const missing = columns.filter((c) => !headers.includes(c));
		if (missing.length) throw new Error(`Onglet « ${name} » : colonne(s) manquante(s) : ${missing.join(', ')}.`);
		return data
			.slice(1)
			.filter((row) => row.some((v) => text(v) !== ''))
			.map((row) => Object.fromEntries(headers.map((h, i) => [h, row[i] ?? null]).filter(([h]) => h)));
	};
}

/* ---------- Description des onglets ---------- */

const numbered = (label, n) => Array.from({ length: n }, (_, i) => `${label} ${i + 1}`);

/** « Nom (coût) : effet » */
function cascade(raw) {
	const m = /^(.*?)\s*\(([^)]*)\)\s*:\s*([\s\S]*)$/.exec(raw);
	return m ? { nom: m[1].trim(), cout: m[2].trim(), description: m[3].trim() } : { nom: '', cout: '', description: raw };
}

function points(raw) {
	const s = text(raw);
	if (!s) return '';
	if (s.toLowerCase() === 'varie') return 'Varie';
	if (!/^-?\d+(\.\d+)?$/.test(s)) return `${s} points`;
	const n = Math.trunc(Number(s));
	return n === 1 ? '1 point' : `${n} points`;
}

const REF = { ref: 'Référence' };
const TALENT = { niveau: 'Niveau', nom: 'Nom', description: 'Description', cout: 'Coût', competenceTalentueuse: 'Compétence Talentueuse', chocVolonte: 'Choc de Volonté' };
const INFO = (nom) => ({ ...REF, category: 'Type', nom, description: 'Description' });
const RULE = (detail, description = 'Effet') => ({ ...REF, category: 'Type', nom: 'Nom', detail, description });

/**
 * clé du fichier : { onglet, champs, requis }
 * Un champ est un nom de colonne, ou [colonnes, conversion].
 * Une ligne est gardée si tous ses champs « requis » (« nom » par défaut) sont remplis.
 */
const TABS = {
	spheres: { tab: 'Sphères', fields: { ...REF, pantheon: 'Panthéon', nom: 'Nom', theme: 'Thème (Motif)', description: 'Description', pouvoirInne: 'Pouvoir Inné', epicentre: 'Épicentre' } },
	dons: { tab: 'Dons', fields: { ...REF, sphere: ['Sphère', (v) => (text(v) === 'Demiurgy' ? 'Démiurgie' : text(v))], niveau: 'Niveau', nom: 'Nom', description: 'Description', cout: 'Coût', duree: 'Durée', cible: 'Cible', chocVolonte: 'Choc de Volonté', distance: 'Distance', action: 'Action', corrompu: 'Corrompu' } },
	talents: { tab: 'Talents', fields: { ...REF, vocation: 'Vocation', ...TALENT } },
	divinites: { tab: 'Divinités', fields: { ...REF, pantheon: 'Panthéon', nom: 'Divinité', titre: 'Titre / Domaine', vocations: [numbered('Vocation', 5), filled], spheres: [numbered('Sphère', 12), filled] } },
	vocations: { tab: 'Vocations', fields: { ...REF, nom: 'Vocation', motsCles: "Mots-Clés d'Exemple", mythos: ['Mythos', yes], dragon: ['Dragon', yes], antagoniste: ['Antagoniste', yes], heros: ['Héros', yes] } },
	talentsSurnat: { tab: 'TalentsSurnat', fields: { ...REF, voie: 'Voie Surnaturelle', ...TALENT } },
	dominion: { tab: 'Dominion', need: ['sphere'], fields: { ...REF, sphere: 'Nom', miracles: [numbered('Miracle Anodin', 6), filled], succesCatastrophique: 'Succès Catastrophique', echecMortel: 'Échec Mortel', cascades: [numbered('Cascade', 4), (v) => filled(v).map(cascade)] } },
	titans: { tab: 'Titans', fields: { ...REF, pantheon: 'Panthéon', nom: 'Titan', titre: 'Titre / Domaine', vocations: [numbered('Vocation', 4), filled], spheres: [numbered('Sphère', 10), filled] } },
	dragons: { tab: 'Dragons', fields: { ...REF, envolee: 'Envolée', nom: 'Dragon', titre: 'Titre / Alias', vocations: [numbered('Vocation', 3), filled], magies: [numbered('Magie', 5), filled] } },
	domaines: { tab: 'Domaines', fields: { ...REF, nom: 'Nom', charmes: 'Charmes', description: 'Description', techInherenteNom: 'Technique Inhérente (Nom)', techInherenteEffet: 'Technique Inhérente (Effet)' } },
	techniques: { tab: 'Techniques', fields: { ...REF, domaine: 'Domaine', nom: 'Nom', jetCompetence: 'Jet de Compétence', cout: 'Coût', duree: 'Durée', cible: 'Cible', portee: 'Portée', description: 'Description' } },
	drakemagic: { tab: 'DrakeMagic', fields: { ...REF, envolee: 'Envolée', nom: 'Nom', description: 'Description' } },
	drakeincantations: { tab: 'DrakeIncantations', need: ['envolee'], fields: { ...REF, envolee: 'Envolée', description: 'Description' } },
	drakespells: { tab: 'DrakeSpells', fields: { ...REF, magie: 'Magie', nom: 'Nom', description: 'Description', cout: 'Coût', duree: 'Durée', cible: 'Cible' } },
	pantheons: { tab: 'Panthéons', fields: { ...REF, nom: 'Nom du Panthéon', region: "Région d'origine", sphere: 'Sphère de Panthéon', vertu1: 'Vertu 1', vertu2: 'Vertu 2', competence1: 'Compétence 1', competence2: 'Compétence 2' } },
	envolees: { tab: 'Envolées', fields: { ...REF, nom: "Nom de l'Envolée", magieSignature: 'Magie de Signature', chiffre: 'Chiffre', defection: 'Défection', competence1: 'Compétence 1', competence2: 'Compétence 2' } },
	talentsDraconiques: { tab: 'TalentsScale', fields: { ...REF, vocation: 'Vocation', nom: 'Nom', description: 'Description' } },
	transformations: { tab: 'Transformations', fields: { ...REF, nom: 'Nom', description: 'Description', transformation: 'Transformation', cout: 'Coût', competenceTalentueuse: ['Compétence Talentueuse', yes] } },
	miracles: { tab: 'Miracles', fields: { ...REF, type: 'Type', nom: 'Nom', cout: 'Coût / Déclencheur', effet: 'Effet' } },
	royaumes: { tab: 'Royaumes', need: ['type'], fields: { ...REF, type: 'Type', usage: 'Usage', description: 'Description' } },
	royaumePoints: { tab: 'RoyaumePoints', need: ['type'], fields: { ...REF, type: 'Type', description: 'Description' } },
	disciples: { tab: 'DisciplesInfos', need: ['category', 'nom'], fields: INFO('Nom') },
	disciplesTag: { tab: 'DisciplesTag', fields: { ...REF, nom: 'Nom', description: 'Description' } },
	creatures: { tab: 'CreaturesInfos', need: ['category', 'nom'], fields: INFO('Élément') },
	guides: { tab: 'GuidesInfos', need: ['category', 'nom'], fields: INFO('Élément') },
	sectes: { tab: 'SectesInfos', need: ['category', 'nom'], fields: INFO('Élément') },
	sanctuaires: { tab: 'SanctuairesInfos', need: ['category', 'nom'], fields: INFO('Élément') },
	qualites: { tab: 'Qualités', fields: { ...REF, livre: 'Livre', category: 'Catégorie', nom: 'Nom', prerequis: 'Prérequis', description: 'Description' } },
	eclats: { tab: 'Eclats', fields: { ...REF, livre: 'Livre', category: 'Catégorie', nom: 'Nom', cout: 'Coût', duree: 'Durée', cible: 'Cible', distance: 'Distance', action: 'Action', recharge: 'Recharge', description: 'Description' } },
	momentum: { tab: 'Momentum', fields: RULE('Déclencheur / Coût') },
	legende: { tab: 'Légende', fields: RULE('Coût / Condition') },
	xp: { tab: 'Experience', fields: RULE('Coût / Gain', 'Détail') },
	desdivins: { tab: 'DéDivin', fields: RULE('Déclencheur / Coût') },
	collateraux: { tab: 'Collateral', fields: RULE('Déclencheur / Coût') },
	conscience: { tab: 'Conscience', fields: RULE('Coût / Condition') },
	cascadescombat: { tab: 'Cascades Combat', fields: { ...REF, category: "Type d'Action", nom: 'Nom', detail: 'Coût', description: 'Effet' } },
	mutationpoints: { tab: 'MutationPoints', fields: { ...REF, nom: 'Option', detail: 'Coût', description: 'Description' } },
	echelle: { tab: 'Echelle', fields: { niveau: ['Niveau', (v) => (text(v) === '' || isNaN(Number(v)) ? null : Math.trunc(Number(v)))], nom: 'Nom', durabilite: 'Durabilité', meneur: 'Meneur', mental: 'Mental', puissance: 'Puissance (physique)', force: 'Force (destructrice)', taille: 'Taille', vitesse: 'Vitesse', bonusNarratif: 'Bonus Narratif (multiplicateur)', bonusDramatique: 'Bonus Dramatique (Amélioration)', exemple: "Exemple d'Application en Jeu" } },
	// Onglets du Sheet absents du Codex actuel (utiles à la fiche, et à ajouter au Codex).
	armes: { tab: 'Armes', fields: { cout: 'Coût', nom: 'Nom', description: 'Description' } },
	armures: { tab: 'Armures', fields: { cout: 'Coût', nom: 'Nom', description: 'Description' } },
	mutations: { tab: 'Mutations', need: ['vocation'], fields: { ...REF, vocation: 'Vocation', description: 'Description', aubaine: 'Aubaine', fleau: 'Fléau' } },
	mecades: { tab: 'MécaDés', fields: { ...REF, nom: 'Concept', description: 'Description' } }
};

/** Onglets lus à part, car fusionnés avec d'autres. */
const MERGED_TABS = ['InneConscience', 'ReliquesInfos', 'ReliquesPoints'];

/* ---------- Conversion ---------- */

export function buildData(sheets) {
	const read = makeReader(sheets);
	const data = {};

	for (const [key, { tab, fields, need = ['nom'] }] of Object.entries(TABS)) {
		const specs = Object.entries(fields).map(([field, spec]) => (Array.isArray(spec) ? [field, ...spec] : [field, spec, text]));
		data[key] = read(tab, specs.flatMap(([, col]) => col))
			.map((r) => Object.fromEntries(specs.map(([field, col, convert]) => [field, convert(Array.isArray(col) ? col.map((c) => r[c]) : r[col])])))
			.filter((x) => need.every((f) => x[f]));
	}

	const conscience = new Map(
		read('InneConscience', ['Sphère', 'Pouvoir Inné (Conscience)']).map((r) => [text(r['Sphère']), text(r['Pouvoir Inné (Conscience)'])])
	);
	for (const s of data.spheres) s.pouvoirConscient = conscience.get(s.nom) ?? '';

	data.reliques = [
		...read('ReliquesInfos', ['Référence', 'Type', 'Nom', 'Description'])
			.map((r) => ({ ref: text(r['Référence']), category: text(r['Type']), nom: text(r['Nom']), cout: '', description: text(r['Description']), kind: 'info' }))
			.filter((r) => r.category && r.nom),
		...read('ReliquesPoints', ['Référence', 'Catégorie', 'Coût (points)', 'Effet'])
			.map((r) => ({ ref: text(r['Référence']), category: text(r['Catégorie']), nom: '', cout: points(r['Coût (points)']), description: text(r['Effet']), kind: 'points' }))
			.filter((r) => r.category)
	];

	data.echelle.sort((a, b) => (a.niveau ?? Infinity) - (b.niveau ?? Infinity));
	return data;
}

/** Arrêt si un onglet a perdu plus de la moitié de ses entrées : plus probablement un accident qu'un choix. */
function checkAgainstPrevious(data, previous) {
	for (const [key, list] of Object.entries(data)) {
		if (!list.length) throw new Error(`« ${key} » est vide.`);
		const before = previous?.[key]?.length ?? 0;
		if (list.length < before / 2) throw new Error(`« ${key} » passe de ${before} à ${list.length} entrées. Vérifie le Sheet.`);
	}
}

async function main() {
	const sheets = await readXlsx(await loadWorkbook(process.argv[2]));
	const data = buildData(sheets);

	const file = new URL('scion-data.json', OUT);
	const previous = await readFile(file, 'utf8').then(JSON.parse, () => null);
	checkAgainstPrevious(data, previous);

	const known = new Set([...Object.values(TABS).map((t) => t.tab), ...MERGED_TABS]);
	const unknown = sheets.map((s) => s.sheet.trim()).filter((n) => !known.has(n));
	if (unknown.length) console.warn(`Onglets du Sheet non repris : ${unknown.join(', ')}`);

	// La version ne dépend que du contenu : le navigateur ne recharge les données que si elles ont changé.
	const version = createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 12);
	const meta = { version, date: new Date().toISOString().slice(0, 10), source: 'Data Scion (Google Sheet)' };
	await writeFile(file, JSON.stringify({ meta, ...data }));
	await writeFile(new URL('scion-version.json', OUT), JSON.stringify(meta));
	const total = Object.values(data).reduce((n, l) => n + l.length, 0);
	console.log(`Data Scion ${version} : ${Object.keys(data).length} listes, ${total} entrées${previous?.meta?.version === version ? ' (inchangé)' : ''}.`);
}

await main();
