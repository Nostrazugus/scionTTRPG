/**
 * Assemble le site publié à partir de la construction (app/build) :
 * - la nouvelle version à la racine ;
 * - le tutoriel de création et la fiche papier, inchangés, à la même adresse ;
 * - les anciennes adresses (fiche.html, mj.html…, /v2/…) qui mènent à la bonne page ;
 * - l'ancien site sous /backup/, sans lien vers lui.
 * Usage : node scripts/assembler.mjs <dossier de sortie>
 */
import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const out = resolve(process.argv[2] ?? '_site');
const KEPT = ['tutoriel-creation.html', 'fiche-impression.html'];

const put = async (path, text) => {
	await mkdir(dirname(join(out, path)), { recursive: true });
	await writeFile(join(out, path), text);
};

/** Page qui en ouvre une autre. `to` : expression JavaScript de l'adresse, relative à la page ; `plain` : la même sans JavaScript. */
const forward = (to, plain) => `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Scion</title>
<script>
var q = new URLSearchParams(location.search), h = location.hash;
location.replace(${to});
</script>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f0e14;color:#f3ead6;font:16px system-ui,sans-serif}a{color:#e6cf9a}</style>
</head>
<body><p>Cette page a changé d’adresse. <a href="${plain}">Ouvrir le site</a></p></body>
</html>
`;

await mkdir(out, { recursive: true });
await cp(join(repo, 'app/build'), out, { recursive: true });

// Anciennes pages.
const table = "(q.get('table') ? '?table=' + encodeURIComponent(q.get('table').trim().toLowerCase()) : '')";
await put('fiche.html', forward("q.get('char') ? 'fiche/' + location.search : './'", './'));
await put('codex.html', forward("'codex/' + location.search + h", 'codex/'));
await put('journal.html', forward(`q.get('table') ? 'journal/' + ${table} : './'`, './'));
// Registre : #pnj/identifiant devient &vue=pnj&id=identifiant.
await put(
	'mj.html',
	forward(
		`q.get('table') ? 'registre/' + ${table} + (function () {
	var parts = h.slice(1).split('/'), view = parts[0] === 'generateur' ? 'outils' : parts[0];
	if (['pj', 'pnj', 'lieux', 'quetes', 'seances', 'toile', 'outils'].indexOf(view) < 0) return '';
	return '&vue=' + view + (parts[1] ? '&id=' + parts[1] : '');
})() : './'`,
		'./'
	)
);

// Adresses d'essai en /v2/ : la même page, sans /v2/.
const pages = (await readdir(join(repo, 'app/build'), { withFileTypes: true })).filter((d) => d.isDirectory() && !['_app', 'data'].includes(d.name)).map((d) => d.name);
await put('v2/index.html', forward("'../' + location.search + h", '../'));
for (const p of pages) await put(`v2/${p}/index.html`, forward(`'../../${p}/' + location.search + h`, `../../${p}/`));
// L'ancien mode hors ligne de /v2/ s'efface de lui-même.
await put(
	'v2/service-worker.js',
	`self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
	.then((keys) => Promise.all(keys.filter((k) => k.startsWith('scion-v2-')).map((k) => caches.delete(k))))
	.then(() => self.registration.unregister())));
`
);

// Pages gardées, et ancien site à part.
for (const f of KEPT) await cp(join(repo, f), join(out, f));
for (const [dir, files] of [[join(repo, 'ancien-site'), await readdir(join(repo, 'ancien-site'))], [repo, KEPT]])
	for (const f of files) await put(`backup/${f}`, (await readFile(join(dir, f), 'utf8')).replace(/<head>/i, '<head>\n<meta name="robots" content="noindex">'));
await put('.nojekyll', '');
