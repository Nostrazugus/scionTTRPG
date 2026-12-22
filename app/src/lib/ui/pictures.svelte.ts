import { SvelteMap } from 'svelte/reactivity';
import { isAddress, signImages } from '#lib/supabase/images.ts';

const HOUR = 3_600_000;
/** Une image introuvable, ou une panne : on redemande plus tard. */
const RETRY = 60_000;

/** Adresses temporaires des images privées, demandées par lots et gardées le temps de la visite. */
class Pictures {
	#urls = new SvelteMap<string, { url: string; until: number }>();
	#wanted = new Set<string>();

	/** L'adresse connue ; undefined tant qu'on ne sait pas, '' si l'image n'existe pas. */
	url = (path: string) => (isAddress(path) ? path : this.#urls.get(path)?.url);

	/** À appeler dans un $effect. */
	want(path: string) {
		if (!path || isAddress(path) || (this.#urls.get(path)?.until ?? 0) > Date.now()) return;
		if (!this.#wanted.size) setTimeout(() => void this.#ask());
		this.#wanted.add(path);
	}
	async #ask() {
		const paths = [...this.#wanted];
		this.#wanted.clear();
		const got = await signImages(paths, (6 * HOUR) / 1000).catch(() => new Map<string, string>());
		for (const p of paths) {
			const url = got.get(p) ?? '';
			this.#urls.set(p, { url, until: Date.now() + (url ? 5 * HOUR : RETRY) });
		}
	}
}
export const pictures = new Pictures();
