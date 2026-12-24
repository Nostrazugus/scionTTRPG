import { resolve } from '$app/paths';
import { OFFLINE } from '#lib/supabase/failure.ts';

export type Row = Record<string, unknown>;

/** Contenu de static/data/scion-data.json : une liste par onglet du Sheet (voir scripts/data-scion.mjs). */
export interface ScionData {
	meta: { version: string; date: string; source: string };
	lists: Record<string, Row[]>;
}

const CACHE = 'scion-data';
let pending: Promise<ScionData> | null = null;

/** Une fois par visite ; en cas d'échec, l'appel suivant réessaie. */
export function loadScionData(): Promise<ScionData> {
	pending ??= load().catch((e) => {
		pending = null;
		throw e;
	});
	return pending;
}

/**
 * Le gros fichier reste dans le navigateur : il n'est retéléchargé que si sa version a changé,
 * et sert aussi quand le réseau manque.
 */
async function load(): Promise<ScionData> {
	const base = `${resolve('/')}data/`;
	const url = `${base}scion-data.json`;
	const cache = 'caches' in globalThis ? await caches.open(CACHE).catch(() => null) : null;
	const saved = await cache?.match(url).then((r) => r?.json().then(split)).catch(() => undefined);

	const latest = await fetch(`${base}scion-version.json`, { cache: 'no-cache' })
		.then((r) => (r.ok ? (r.json() as Promise<{ version: string }>) : null))
		.catch(() => null);
	if (saved && (!latest || latest.version === saved.meta.version)) return saved;

	try {
		const res = await fetch(url, { cache: 'no-cache' });
		if (!res.ok) throw new Error(`données indisponibles (${res.status})`);
		// Navigateur plein ou navigation privée : on se passe de la copie.
		await cache?.put(url, res.clone()).catch(() => {});
		return split(await res.json());
	} catch (e) {
		if (saved) return saved;
		throw e instanceof TypeError ? new Error(OFFLINE) : e;
	}
}

function split({ meta, ...lists }: { meta: ScionData['meta'] } & Record<string, unknown>): ScionData {
	return { meta, lists: lists as Record<string, Row[]> };
}
