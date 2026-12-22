/** Recherche du Codex : termes combinés par ET / OU / SAUF, mot entier, majuscules, accents. */

export interface SearchOptions {
	wholeWord: boolean;
	matchCase: boolean;
	matchAccents: boolean;
	nameOnly: boolean;
}

export const DEFAULT_OPTIONS: SearchOptions = { wholeWord: false, matchCase: false, matchAccents: false, nameOnly: false };

export interface Term {
	text: string;
	exclude: boolean;
}

export interface Query {
	terms: Term[];
	/** toutes les étiquettes, ou au moins une (les exclusions s'appliquent toujours) */
	mode: 'all' | 'any';
}

/**
 * « Eau ET Ténèbres », « Eau OU Ténèbres », « Eau SAUF Ténèbres ». Les mots de liaison ne comptent
 * qu'en majuscules : « arc et flèche » reste une seule expression.
 * `mode` n'est renvoyé que si la saisie le précise ; OU l'emporte si les deux sont mélangés.
 */
export function parseQuery(input: string): { terms: Term[]; mode?: Query['mode'] } {
	const terms: Term[] = [];
	let mode: Query['mode'] | undefined;
	let exclude = false;
	for (const part of input.split(/(?:^|\s+)(ET|OU|SAUF)(?=\s|$)/)) {
		if (part === 'SAUF') exclude = true;
		else if (part === 'ET' || part === 'OU') {
			exclude = false;
			if (part === 'OU') mode = 'any';
			else mode ??= 'all';
		} else if (part.trim()) {
			terms.push({ text: part.trim(), exclude });
			exclude = false;
		}
	}
	return { terms, mode };
}

/** Repli lettre à lettre : la longueur ne change pas, les positions restent valables pour le surlignage. */
export function fold(s: string, o: Pick<SearchOptions, 'matchCase' | 'matchAccents'>): string {
	if (o.matchCase && o.matchAccents) return s;
	let out = '';
	for (let i = 0; i < s.length; i++) {
		let c = s[i];
		if (c > '\x7f') {
			if (c === '’') c = "'";
			else if (!o.matchAccents) c = c.normalize('NFD')[0];
		}
		if (!o.matchCase) {
			const low = c.toLowerCase();
			if (low.length === 1) c = low;
		}
		out += c;
	}
	return out;
}

const isWord = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

/** Positions d'un terme déjà replié dans un texte déjà replié. */
function* find(hay: string, needle: string, wholeWord: boolean): Generator<number> {
	if (!needle) return;
	for (let i = hay.indexOf(needle); i !== -1; i = hay.indexOf(needle, i + 1)) {
		if (!wholeWord || (!isWord(hay[i - 1]) && !isWord(hay[i + needle.length]))) yield i;
	}
}

const has = (hay: string, needle: string, wholeWord: boolean) => !find(hay, needle, wholeWord).next().done;

/** Textes déjà repliés, gardés tant que les options ne changent pas : la frappe reste fluide sur téléphone. */
let folded = { key: '', texts: new Map<string, string>() };

/** Prépare la recherche une fois pour toutes les entrées. */
export function makeMatcher(q: Query, o: SearchOptions): (text: string) => boolean {
	const wanted = q.terms.filter((t) => !t.exclude).map((t) => fold(t.text, o));
	const banned = q.terms.filter((t) => t.exclude).map((t) => fold(t.text, o));
	const key = `${o.matchCase}${o.matchAccents}`;
	if (folded.key !== key) folded = { key, texts: new Map() };
	const { texts } = folded;
	return (text) => {
		let hay = texts.get(text);
		if (hay === undefined) texts.set(text, (hay = fold(text, o)));
		const hit = (n: string) => has(hay, n, o.wholeWord);
		if (banned.some(hit)) return false;
		return !wanted.length || (q.mode === 'any' ? wanted.some(hit) : wanted.every(hit));
	};
}

/** Découpe un texte en morceaux, trouvés ou non, pour le surlignage. */
export function highlight(text: string, q: Query, o: SearchOptions): { text: string; hit: boolean }[] {
	const needles = q.terms.filter((t) => !t.exclude).map((t) => fold(t.text, o));
	if (!needles.length) return [{ text, hit: false }];
	const hay = fold(text, o);
	const ranges = needles
		.flatMap((n) => [...find(hay, n, o.wholeWord)].map((i) => [i, i + n.length] as [number, number]))
		.sort((a, b) => a[0] - b[0]);
	const out: { text: string; hit: boolean }[] = [];
	let pos = 0;
	for (const [start, end] of ranges) {
		if (end <= pos) continue;
		const from = Math.max(start, pos);
		if (from > pos) out.push({ text: text.slice(pos, from), hit: false });
		out.push({ text: text.slice(from, end), hit: true });
		pos = end;
	}
	if (pos < text.length) out.push({ text: text.slice(pos), hit: false });
	return out;
}
