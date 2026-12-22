import type { Codex, Entry } from './catalog.ts';
import { DEFAULT_OPTIONS, fold } from './search.ts';

/** Entrées dont le nom commence par le texte, puis dont un mot commence ainsi, puis qui le contiennent. */
export function makeNames(codex: Codex) {
	const names = [...codex.entries.values()].map((entry) => ({ entry, name: fold(entry.name, DEFAULT_OPTIONS) }));
	return (text: string, skip: (e: Entry) => boolean, max = 8): Entry[] => {
		const t = fold(text, DEFAULT_OPTIONS);
		const rank = (n: string) => (n.startsWith(t) ? 0 : n.includes(` ${t}`) || n.includes(`'${t}`) ? 1 : n.includes(t) ? 2 : 3);
		return names
			.map(({ entry, name }) => ({ entry, r: rank(name), length: name.length }))
			.filter((x) => x.r < 3 && !skip(x.entry))
			.sort((a, b) => a.r - b.r || a.length - b.length)
			.slice(0, max)
			.map((x) => x.entry);
	};
}
