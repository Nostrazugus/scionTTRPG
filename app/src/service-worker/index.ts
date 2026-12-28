/**
 * Codex hors ligne : après une première visite, la page s'ouvre sans réseau.
 * Les données du Codex ont leur propre copie (voir lib/data/scion-data.ts) ; Supabase n'est jamais intercepté.
 */
import { self } from '$app/service-worker';
import { immutable, prerendered } from '$app/manifest';
import { resolve } from '$app/paths';
import { version } from '$app/env';

const CACHE = `scion-site-${version}`;
const FONTS = 'scion-polices';
const root = resolve('/');
const files = new Set(immutable.map((f) => root + f.path.replace(/^\//, '')));
const pages = prerendered.map((p) => root + p.path.replace(/^\//, ''));

self.addEventListener('install', (event) => {
	// MapLibre pèse lourd et ne sert qu'aux cartes au style retouché, en ligne.
	event.waitUntil(caches.open(CACHE).then((c) => c.addAll([...[...files].filter((f) => !f.includes('/maplibre-gl')), ...pages])));
});

// Une nouvelle version attend la fermeture des onglets ouverts sur l'ancienne, puis efface sa copie.
self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k.startsWith('scion-site-') && k !== CACHE).map((k) => caches.delete(k))))
			.then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;
	const url = new URL(request.url);

	if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) event.respondWith(font(request));
	else if (url.origin !== location.origin) return;
	else if (files.has(url.pathname)) event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request)));
	// Pages : toujours la dernière version en ligne ; la copie ne sert que sans réseau.
	else if (request.mode === 'navigate') event.respondWith(fetch(request).catch(async () => (await caches.match(request, { ignoreSearch: true })) ?? Response.error()));
});

async function font(request: Request): Promise<Response> {
	const cache = await caches.open(FONTS);
	const hit = await cache.match(request);
	if (hit) return hit;
	const res = await fetch(request);
	if (res.ok || res.type === 'opaque') await cache.put(request, res.clone());
	return res;
}
