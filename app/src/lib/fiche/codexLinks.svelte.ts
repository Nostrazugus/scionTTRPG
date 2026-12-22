import { buildCodex, slug, type Codex, type Entry } from '#lib/codex/catalog.ts';
import type { ScionData } from '#lib/data/scion-data.ts';

/** Adresses des entrées du Codex que la fiche cite par leur nom. */
class CodexLinks {
	#base = $state('');
	/** Le Codex entier, pour la fenêtre flottante. */
	codex = $state.raw<Codex | null>(null);
	#index = $state.raw(new Map<string, Entry[]>());

	load(data: ScionData) {
		const index = new Map<string, Entry[]>();
		const codex = buildCodex(data);
		for (const e of codex.entries.values()) {
			const key = `${e.tab}/${slug(e.name)}`;
			index.set(key, [...(index.get(key) ?? []), e]);
		}
		this.#index = index;
		this.codex = codex;
	}
	/** Adresse de la page Codex, table comprise. */
	setBase(href: string) {
		this.#base = href;
	}
	/** `within` départage deux entrées du même nom : la Vocation d'un Talent, la Sphère d'un Don… */
	href(tab: string, name: string, within = ''): string {
		const found = name ? this.#index.get(`${tab}/${slug(name)}`) : undefined;
		if (!found) return '';
		return `${this.#base}#${(found.find((e) => within && e.sub.split(' · ').includes(within)) ?? found[0]).id}`;
	}
}
export const codexLinks = new CodexLinks();
