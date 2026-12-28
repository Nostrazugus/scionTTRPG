import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Le site est publié sous /scionTTRPG sur GitHub Pages.
// BASE_PATH est fourni par l'action de déploiement ; vide en développement local.
const base = (process.env.BASE_PATH ?? '') as '' | `/${string}`;

export default defineConfig({
	// Le pont entre Leaflet et MapLibre reçoit MapLibre quand une carte en a besoin (voir lib/ui/maplibre.ts).
	resolve: { alias: [{ find: /^maplibre-gl$/, replacement: fileURLToPath(new URL('./src/lib/ui/maplibre.ts', import.meta.url)) }] },
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter({ pages: 'build', assets: 'build', fallback: '404.html', strict: true }),
			paths: { base }
		})
	]
});
