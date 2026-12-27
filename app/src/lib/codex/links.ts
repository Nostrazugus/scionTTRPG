import type { Codex, Entry, Tab } from './catalog.ts';

/** L'entrée que désigne la fin d'une adresse ; abîmée (« %E9 »), elle est rendue telle quelle. */
export function fromHash(hash: string): string {
	const id = hash.replace(/^#/, '');
	try {
		return decodeURIComponent(id);
	} catch {
		return id;
	}
}

/** Termes de règles et entrées cités dans un texte : ce qui devient cliquable. */

export interface Mark {
	start: number;
	end: number;
	/** Une seule entrée : simple renvoi. */
	to?: string;
	/** Bulle : les définitions à montrer sans quitter l'entrée. */
	define?: Definition;
}
export interface Definition {
	term: string;
	entries: Entry[];
	/** La règle occupe tout un onglet (Momentum, Échelle…). */
	tab?: Tab;
}

/** Mots de règles → entrée ou onglet qui les explique. */
const RULES: [pattern: string, target: string][] = [
	['Améliorations?', 'mecades/ameliorations-et-complications'],
	['Complications?', 'mecades/ameliorations-et-complications'],
	['Seuils? de Réussite|Paliers?', 'mecades/palier-et-seuil-de-reussite'],
	['Difficultés?', 'mecades/difficulte'],
	['Consolations?', 'mecades/consolation'],
	['Actions? [Mm]ixtes?', 'mecades/actions-mixtes-et-difficulte'],
	["Exploits? d['’]Échelle|Échelles?", 'echelle'],
	['Momentum', 'momentum'],
	['Légende', 'legende'],
	['Conscience', 'conscience'],
	['Dommages Collatéraux', 'collateraux'],
	['Dés? (?:Divins?|de [Dd]ivinité)|dés? de [Dd]ivinité', 'desdivins']
];

/**
 * « Feu », « Sage » ou « Critique » sont aussi des mots courants : un nom d'un seul mot n'est reconnu
 * que si la phrase dit de quoi il s'agit (« Sphère du Feu », « points en Sage », « cascade Critique »).
 */
const ART = "(?:(?:de la|de l'|du|des|de|d'|en|la|le|les|l') ?)?";
const CONTEXT: [tab: string, before: RegExp][] = [
	['spheres', new RegExp(`Sphères? ${ART}$`)],
	['vocations', new RegExp(`(?:Vocations?|[Pp]oints|[Vv]aleur|[Rr]ang) (?:de |d'|en )$`)],
	['cascadescombat', /[Cc]ascades? $/],
	['armes', /[ée]tiquettes? (?:d'arme )?$|dommages? (?:entre )?$/],
	['armures', /[ée]tiquettes? d'armure $|Armure $/],
	['domaines', new RegExp(`Domaines? ${ART}$`)],
	['drakemagic', new RegExp(`Magies? ${ART}$`)],
	['envolees', /Envolées? (?:: |des )?$/],
	['eclats', /Éclats? $/],
	['qualites', /Qualités? (?:Antagoniste )?$/],
	['sorts', /Sorts? $/],
	['dons', /Dons? $/],
	['talents', /Talents? $/]
];
/** Noms assez particuliers pour être reconnus partout. */
const ANYWHERE = new Set(['pantheons']);
/** Leurs textes sont des titres (« Dieu de la Conscience ») : pas de termes de règles dedans. */
const TITLES = new Set(['divinites', 'titans', 'dragons']);
/** Titres de paragraphes (« 1 point », « Titre Légendaire »), jamais cités comme des entrées. */
export const NEVER = new Set(['reliques', 'creationreliques', 'disciples', 'disciplestag', 'creatures', 'guides', 'sectes', 'sanctuaires', 'mutationpoints', 'royaumes', 'xp', 'momentum', 'legende', 'conscience', 'desdivins', 'collateraux', 'echelle', 'mecades', 'dominion', 'mutations', 'incantations']);

const escape = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const plain = (v: string) => v.replace(/’/g, "'");
const word = (inner: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${inner})(?![\\p{L}\\p{N}])`, 'gu');

export type Linker = (text: string, self: Entry) => Mark[];

export function makeLinker(codex: Codex): Linker {
	const names = new Map<string, Entry[]>();
	for (const e of codex.entries.values()) {
		if (NEVER.has(e.tab) || e.name.length < 3) continue;
		const key = plain(e.name);
		names.set(key, [...(names.get(key) ?? []), e]);
	}
	const anyName = word([...names.keys()].sort((a, b) => b.length - a.length).map(escape).join('|'));
	const rules = RULES.map(([pattern, target]) => ({ re: word(pattern), whole: new RegExp(`^(?:${pattern})$`), target }));

	return (text, self) => {
		const src = plain(text);
		const marks: Mark[] = [];
		const seen = new Set<string>([self.id]);
		const free = (start: number, end: number) => marks.every((m) => end <= m.start || start >= m.end);

		let last: { end: number; tab: string } | null = null;
		for (const m of src.matchAll(anyName)) {
			const start = m.index;
			const end = start + m[0].length;
			const all = names.get(m[0])!;
			const before = src.slice(Math.max(0, start - 40), start);
			// « Cascades Repousser et Renverser » : le deuxième nom est de la même famille que le premier.
			const follows: string = last && /^(?: ?, ?| et | ou |, et |, ou )$/.test(src.slice(last.end, start)) ? last.tab : '';
			const said = CONTEXT.find(([tab, re]) => all.some((e) => e.tab === tab) && re.test(before))?.[0] ?? '';
			const needs = /Prérequis : $/.test(before) ? self.tab : '';
			const tab: string =
				[needs, said, follows].find((t) => t && all.some((e) => e.tab === t)) ??
				all.find((e) => ANYWHERE.has(e.tab))?.tab ??
				(/[ ']/.test(m[0]) ? (all.find((e) => e.tab === self.tab) ?? all[0]).tab : '');
			// « réserve de Dommages Collatéraux » parle de la règle, pas de la Qualité du même nom.
			if (!tab || (!said && rules.some((r) => r.whole.test(m[0])))) continue;
			last = { end, tab };
			const entries = all.filter((e) => e.tab === tab);
			if (entries.includes(self) || seen.has(entries[0].id)) continue;
			seen.add(entries[0].id);
			// Plusieurs entrées du même nom (la cascade Critique existe pour chaque arme) : la bulle les montre toutes.
			if (entries.length > 1 || tab === 'armes' || tab === 'armures') marks.push({ start, end, define: { term: m[0], entries } });
			else marks.push({ start, end, to: entries[0].id });
		}

		for (const { re, target } of TITLES.has(self.tab) ? [] : rules) {
			const entry = codex.entries.get(target);
			const tab = codex.tabs.get(target);
			if ((!entry && !tab) || entry === self || self.tab === target) continue;
			// Une seule fois par texte : la lecture reste confortable.
			for (const m of src.matchAll(re)) {
				const start = m.index;
				const end = start + m[0].length;
				if (!free(start, end)) continue;
				marks.push({ start, end, define: { term: text.slice(start, end), entries: entry ? [entry] : tab!.entries, tab } });
				break;
			}
		}
		return marks.sort((a, b) => a.start - b.start);
	};
}
