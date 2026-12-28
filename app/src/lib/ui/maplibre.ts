/**
 * MapLibre, chargé seulement par une carte au style retouché. Ses fichiers restent des pièces jointes du site :
 * le service worker ne les copie pas d'avance chez ceux qui n'en ont pas besoin (voir service-worker).
 * `vite.config.ts` donne ce module à maplibre-gl-leaflet à la place de `maplibre-gl`.
 */
import code from 'maplibre-gl/dist/maplibre-gl.mjs?url';
import worker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

type Lib = typeof import('maplibre-gl');
export let Map: Lib['Map'];
let loading: Promise<void> | undefined;

export function loadMaplibre(): Promise<void> {
	return (loading ??= (async () => {
		const lib = (await import(/* @vite-ignore */ code)) as Lib;
		lib.setWorkerUrl(new URL(worker, location.href).href);
		Map = lib.Map;
	})().catch((e) => {
		loading = undefined;
		throw e;
	}));
}
