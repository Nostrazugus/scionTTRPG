import { NEVER } from '#lib/codex/links.ts';
import type { Codex, Entry } from '#lib/codex/catalog.ts';

/**
 * Mise en forme des articles, écrite dans le texte lui-même. Les anciens articles (gras, italique) se
 * lisent tels quels ; un tiret de dialogue en début de ligne reste un tiret.
 */
export interface Span {
	text: string;
	bold?: boolean;
	italic?: boolean;
	/** Entrée du Codex : « divinites/baldr ». */
	to?: string;
}
export type Block =
	| { kind: 'p' | 'h'; spans: Span[] }
	| { kind: 'quote'; spans: Span[]; who: string }
	| { kind: 'list'; items: Span[][] }
	| { kind: 'sep' };

export const HEADING = '## ';
export const QUOTE = '> ';
export const BULLET = '• ';
export const SEPARATOR = '✦ ✦ ✦';
const WHO = '— ';

const MARK = /\[([^\]\n]+)\]\(codex:([\w/-]+)\)|\*\*([^*]+?)\*\*|\*([^*]+?)\*/;

export function spans(text: string, style: Omit<Span, 'text'> = {}): Span[] {
	const out: Span[] = [];
	let rest = text;
	for (let m = MARK.exec(rest); m; m = MARK.exec(rest)) {
		if (m.index) out.push({ ...style, text: rest.slice(0, m.index) });
		if (m[1]) out.push({ ...style, text: m[1], to: m[2] });
		else if (m[3]) out.push(...spans(m[3], { ...style, bold: true }));
		else out.push(...spans(m[4], { ...style, italic: true }));
		rest = rest.slice(m.index + m[0].length);
	}
	if (rest) out.push({ ...style, text: rest });
	return out;
}

export function blocks(body: string): Block[] {
	const out: Block[] = [];
	let kind: 'p' | 'quote' | 'list' | '' = '';
	let lines: string[] = [];
	const flush = () => {
		if (kind === 'p') out.push({ kind, spans: spans(lines.join('\n')) });
		else if (kind === 'list') out.push({ kind, items: lines.map((l) => spans(l)) });
		else if (kind === 'quote') {
			const who = lines.length > 1 && lines.at(-1)!.startsWith(WHO) ? lines.pop()!.slice(WHO.length) : '';
			out.push({ kind, spans: spans(lines.join('\n')), who });
		}
		kind = '';
		lines = [];
	};
	const push = (to: typeof kind, line: string) => {
		if (kind !== to) flush();
		kind = to;
		lines.push(line);
	};
	for (const raw of body.replace(/\r\n?/g, '\n').split('\n')) {
		const line = raw.trimEnd();
		if (!line.trim()) flush();
		else if (line.trim() === SEPARATOR) {
			flush();
			out.push({ kind: 'sep' });
		} else if (line.startsWith(HEADING)) {
			flush();
			out.push({ kind: 'h', spans: spans(line.slice(HEADING.length)) });
		} else if (line.startsWith(QUOTE)) push('quote', line.slice(QUOTE.length));
		else if (line.startsWith(BULLET)) push('list', line.slice(BULLET.length));
		else push('p', raw);
	}
	flush();
	return out;
}

/** Le texte sans sa mise en forme, pour la recherche. */
export function bare(body: string): string {
	return blocks(body)
		.map((b) => (b.kind === 'sep' ? [] : b.kind === 'list' ? b.items.flatMap((i) => [...i, { text: ' ' }]) : b.spans).map((s) => s.text).join('') + (b.kind === 'quote' ? ` ${b.who}` : ''))
		.join('\n');
}

/** Lettrine : seulement sur un premier paragraphe assez long pour la porter. */
export function dropCap(list: Block[]): boolean {
	const first = list[0];
	if (first?.kind !== 'p' || first.spans[0].bold || first.spans[0].italic || first.spans[0].to) return false;
	const text = first.spans.map((s) => s.text).join('');
	return text.length >= 200 && /^\p{L}/u.test(text);
}

/* ---------- Mots du Codex ---------- */

export interface Mention {
	text: string;
	start: number;
	/** Plusieurs entrées peuvent porter ce nom. */
	entries: Entry[];
}
/** Un nom d'un seul mot n'est proposé que si c'est un nom propre : « Feu » ou « Sage » sont aussi des mots courants. */
const PROPER = new Set(['divinites', 'titans', 'dragons', 'pantheons']);
const plain = (v: string) => v.replace(/’/g, "'");

export function makeMentions(codex: Codex): (body: string, ignored: string[]) => Mention[] {
	const names = new Map<string, Entry[]>();
	for (const e of codex.entries.values()) {
		if (NEVER.has(e.tab) || e.name.length < 3 || (!/[ '’]/.test(e.name) && !PROPER.has(e.tab))) continue;
		const key = plain(e.name);
		names.set(key, [...(names.get(key) ?? []), e]);
	}
	const list = [...names.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
	const any = new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.join('|')})(?![\\p{L}\\p{N}])`, 'gu');
	return (body, ignored) => {
		if (!list.length) return [];
		const seen = new Set(ignored.map(plain));
		// Un nom déjà lié une fois n'est plus proposé.
		const src = plain(body).replace(/\[([^\]\n]+)\]\(codex:[\w/-]+\)/g, (all, name: string) => {
			seen.add(name);
			return ' '.repeat(all.length);
		});
		const out: Mention[] = [];
		for (const m of src.matchAll(any)) {
			if (seen.has(m[0])) continue;
			seen.add(m[0]);
			out.push({ text: body.slice(m.index, m.index + m[0].length), start: m.index, entries: names.get(m[0])! });
		}
		return out;
	};
}
export const linkMention = (body: string, m: Mention, to: Entry) => `${body.slice(0, m.start)}[${m.text}](codex:${to.id})${body.slice(m.start + m.text.length)}`;
