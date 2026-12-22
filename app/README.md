# Scion

Application SvelteKit (TypeScript, mode statique) publiée à la racine du site sur GitHub Pages.
`scripts/assembler.mjs` y ajoute les redirections des anciennes adresses et l'ancien site (`ancien-site/`) sous `/backup/`.
Plan : voir le document « Plan de migration du site Scion vers Svelte ».

```sh
npm ci
npm run dev        # développement local
npm run check      # vérification des types
BASE_PATH=/scionTTRPG npm run build   # même construction que l'action GitHub
```

- `src/lib/supabase/client.ts` : client Supabase unique.
- `src/lib/data/` : chargement de Data Scion (étape 2).
