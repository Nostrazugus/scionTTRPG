/**
 * Les 10 thèmes choisis par Hugues (étape 0 bis, piste C aux couleurs de A).
 * Un thème ne change que les couleurs et la police des titres : la mise en page
 * et les animations sont les mêmes pour tous.
 * Source : canevas « Scion, pistes d'identité visuelle », écran PisteCA.
 */

export type ThemeId =
	| 'pantheon'
	| 'celeste'
	| 'parchemin'
	| 'olympe'
	| 'titan'
	| 'asgard'
	| 'netjer'
	| 'shen'
	| 'neon'
	| 'mythos';

export interface Theme {
	id: ThemeId;
	name: string;
	light: boolean;
	/** Famille Google Fonts de la police des titres, au format du paramètre « family ». */
	fontFamilyParam: string;
	colors: {
		bg: string;
		panel: string;
		line: string;
		dotoff: string;
		line2: string;
		muted: string;
		sub: string;
		acc: string;
		acc2: string;
		text: string;
		text2: string;
		chip: string;
		onacc: string;
		/** Couleurs qui ont un sens, lisibles en texte : réussite, danger, Conscience, Héritage. */
		good: string;
		bad: string;
		rare: string;
		cool: string;
	};
	display: string;
	/** Pour un texte entier dans l'esprit des titres : la même police, sauf si elle n'a que des capitales. */
	reading: string;
}

type Row = [ThemeId, string, ...string[]];

// Ordre des couleurs : bg, panel, line, dotoff, line2, muted, sub, acc, acc2, text, text2, chip, onacc
const ROWS: Row[] = [
	['pantheon', 'Panthéon nocturne', '#0f0e14', '#17151f', '#2a2735', '#3a3548', '#5b5470', '#9d97ad', '#b3adc2', '#d4a857', '#e6cf9a', '#f3ead6', '#e8e0cc', '#211e2b', '#1a1408'],
	['celeste', 'Aura céleste', '#0a0e1c', '#141a2e', '#232c48', '#26304d', '#3b4870', '#97a3c4', '#a9b3cf', '#7adceb', '#c9b8f7', '#eef2ff', '#dfe5f7', '#1d2540', '#0a0e1c'],
	['parchemin', 'Parchemin', '#f4efe4', '#fbf8f1', '#ddd3c0', '#d8cdb8', '#b9ab92', '#6b604f', '#5a5043', '#a8321c', '#7a2a18', '#1d1a16', '#2e2a24', '#ece4d4', '#fbf8f1'],
	['olympe', 'Olympe', '#f2f1ec', '#ffffff', '#d9dbe0', '#cfd4dc', '#a9b2c0', '#5b6577', '#4a5466', '#24558a', '#765812', '#141a24', '#262e3c', '#e6eaf0', '#ffffff'],
	['titan', 'Titanomachie', '#120f0e', '#1c1715', '#332924', '#3a2e28', '#5e4a40', '#a8968c', '#bfaea4', '#e2552b', '#f2a33a', '#f5e9e2', '#e8d8cf', '#2a201c', '#120f0e'],
	['asgard', 'Asgard', '#11161b', '#19212a', '#2b3743', '#33414f', '#526476', '#93a4b5', '#a9b8c6', '#a8c7d8', '#c9965a', '#eef3f7', '#dbe4ec', '#22303c', '#11161b'],
	['netjer', 'Netjer', '#17130e', '#211b14', '#3a3024', '#45392b', '#6b5a44', '#ab9c86', '#c2b39c', '#3fb8a8', '#d9b45a', '#f6eedf', '#e9dfcc', '#2c241b', '#17130e'],
	['shen', 'Jade', '#0e1512', '#16201b', '#263630', '#2e4038', '#4a6358', '#8fa89c', '#a6bdb2', '#5fb98a', '#e37868', '#eef5f1', '#dbe8e1', '#1f2d27', '#0e1512'],
	['neon', 'Néon urbain', '#0b0b12', '#14141f', '#26263a', '#2e2e45', '#4b4b6e', '#9a9ab8', '#b0b0cc', '#ff3ea5', '#2de2e6', '#f4f4ff', '#e2e2f2', '#1e1e30', '#0b0b12'],
	['mythos', 'Mythos', '#0d0f0c', '#151a14', '#263024', '#2d392b', '#4b5c47', '#93a38d', '#aab8a4', '#a7d65c', '#c48be8', '#eef3e8', '#dde6d7', '#1e261c', '#0d0f0c']
];

const DISPLAY: Record<ThemeId, [string, string]> = {
	pantheon: ["'Fraunces', Georgia, serif", 'Fraunces:opsz,wght@9..144,600'],
	celeste: ["'Marcellus', Georgia, serif", 'Marcellus'],
	parchemin: ["'Cormorant Garamond', Georgia, serif", 'Cormorant+Garamond:wght@600'],
	olympe: ["'Cinzel', Georgia, serif", 'Cinzel:wght@500'],
	titan: ["'Cinzel', Georgia, serif", 'Cinzel:wght@500'],
	asgard: ["'Cinzel', Georgia, serif", 'Cinzel:wght@500'],
	netjer: ["'Philosopher', Georgia, serif", 'Philosopher:wght@700'],
	shen: ["'Cormorant Garamond', Georgia, serif", 'Cormorant+Garamond:wght@600'],
	neon: ["'Space Grotesk', system-ui, sans-serif", 'Space+Grotesk:wght@500'],
	mythos: ["'Marcellus', Georgia, serif", 'Marcellus']
};

const KEYS = ['bg', 'panel', 'line', 'dotoff', 'line2', 'muted', 'sub', 'acc', 'acc2', 'text', 'text2', 'chip', 'onacc'] as const;

/** Police d'une lettre manuscrite ou d'un document trouvé. */
export const LETTER: [string, string] = ["'EB Garamond', Georgia, serif", 'EB+Garamond:ital,wght@0,400;1,400'];

const SENSE = {
	dark: { good: '#6fc48d', bad: '#e07a77', rare: '#b9a0ee', cool: '#8bb8e6' },
	light: { good: '#1f6b3d', bad: '#a8302b', rare: '#6440b0', cool: '#265c94' }
};

const isLight = (id: ThemeId) => id === 'parchemin' || id === 'olympe';
export const THEMES: Theme[] = ROWS.map(([id, name, ...c]) => ({
	id,
	name,
	light: isLight(id),
	display: DISPLAY[id][0],
	reading: DISPLAY[id][0].includes('Cinzel') ? LETTER[0] : DISPLAY[id][0],
	fontFamilyParam: DISPLAY[id][1],
	colors: { ...Object.fromEntries(KEYS.map((k, i) => [k, c[i]])), ...SENSE[isLight(id) ? 'light' : 'dark'] } as Theme['colors']
}));

export const DEFAULT_THEME: ThemeId = 'pantheon';

/** Anciens thèmes du site actuel (clé « scionFiche:theme ») vers les nouveaux. */
export const LEGACY_THEME_MAP: Record<string, ThemeId> = {
	classique: 'pantheon',
	medievale: 'parchemin',
	psychedelique: 'mythos',
	olympe: 'olympe',
	titan: 'titan',
	'neon-urbain': 'neon'
};

export function getTheme(id: string | null | undefined): Theme {
	return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
