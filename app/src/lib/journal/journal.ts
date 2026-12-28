import type { Article, Kind } from '#lib/supabase/journal.ts';
import { of } from '#lib/fiche/types.ts';
import { bare } from './text.ts';

export const KINDS: Record<Kind, string> = {
	recit: 'Récit de séance',
	intime: 'Journal intime',
	lettre: 'Lettre ou document trouvé',
	note: 'Note hors jeu'
};
export const EMOJIS: Record<string, string> = { '⚡': 'Électrisant', '😂': 'Drôle', '😱': 'Effrayant', '❤️': 'J’adore' };

/** « 12 décembre 2026 » */
export const longDate = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
/** « 14 décembre à 21:04 », l'année en plus si ce n'est pas celle-ci. */
export function moment(iso: string): string {
	const d = new Date(iso);
	const day = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
	return `${day} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

/** Page d'adieu d'un personnage dont le joueur est parti : trois fins au choix, à compléter. Rien ne dit s'il ou elle. */
export const farewell = (name: string) => ({
	title: `Adieu à ${name}`,
	body: `(Garde la fin qui convient, efface les autres, puis complète.)

## Mort
C’est à … que l’histoire ${of(name)} s’est arrêtée. Ce jour-là, …

## Disparition
Personne n’a revu ${name} depuis … Certains disent que …

## Départ en quête
Un matin, ${name} a pris la route pour …, sans promettre de revenir.`
});

export interface Session {
	/** null : articles sans séance. */
	number: number | null;
	date: string | null;
	articles: Article[];
}
/** Date d'une séance, d'après ses articles : la plus fréquente. */
export function sessionDate(articles: Article[], number: number | null): string | null {
	if (number === null) return null;
	const count = new Map<string, number>();
	for (const a of articles) if (a.session_number === number && a.session_date) count.set(a.session_date, (count.get(a.session_date) ?? 0) + 1);
	return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
/** Numéro et date de la dernière séance racontée. */
export function lastSession(articles: Article[]): { session_number: number | null; session_date: string | null } {
	const number = articles.reduce<number | null>((n, a) => (a.session_number !== null && a.session_number > (n ?? 0) ? a.session_number : n), null);
	return { session_number: number, session_date: sessionDate(articles, number) };
}
/**
 * La frise : une séance après l'autre, la dernière en haut, ses articles du plus récent au plus ancien.
 * Les articles sans séance passent devant quand l'un d'eux est le plus récent de tous.
 */
export function timeline(articles: Article[]): Session[] {
	const sorted = [...articles].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
	const numbers = [...new Set(sorted.map((a) => a.session_number))].filter((n) => n !== null).sort((a, b) => b - a);
	const of = (number: number | null): Session => ({ number, date: sessionDate(sorted, number), articles: sorted.filter((a) => a.session_number === number) });
	const out = numbers.map(of);
	const loose = of(null);
	if (!loose.articles.length) return out;
	return sorted[0].session_number === null ? [loose, ...out] : [...out, loose];
}

export interface Filters {
	text: string;
	session: string;
	kind: string;
	/** « j:<id du joueur> » ou « p:<nom du personnage> ». */
	who: string;
}
const fold = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'").toLowerCase();
export function filterArticles(articles: Article[], f: Filters): Article[] {
	const words = fold(f.text).split(/\s+/).filter(Boolean);
	return articles.filter((a) => {
		if (f.session && String(a.session_number ?? 'sans') !== f.session) return false;
		if (f.kind && a.kind !== f.kind) return false;
		if (f.who.startsWith('j:') && a.author_id !== f.who.slice(2)) return false;
		if (f.who.startsWith('p:') && a.signed_as !== f.who.slice(2)) return false;
		if (!words.length) return true;
		const text = fold([a.title, a.signed_as, bare(a.body)].filter(Boolean).join(' '));
		return words.every((w) => text.includes(w));
	});
}

/** Une partie du livre exporté par séance, dans l'ordre où elles ont été jouées ; le reste à la fin. */
export function chapters(articles: Article[], only: { session: string; notes: boolean }): Session[] {
	const kept = articles.filter((a) => a.visibility === 'tous' && (only.notes || a.kind !== 'note') && (!only.session || String(a.session_number ?? 'sans') === only.session));
	const all = timeline(kept).map((s) => ({ ...s, date: sessionDate(articles, s.number), articles: s.articles.toReversed() }));
	return [...all.filter((s) => s.number !== null).reverse(), ...all.filter((s) => s.number === null)];
}
