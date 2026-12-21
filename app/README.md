# Scion — nouvelle version (prototype)

Application SvelteKit (TypeScript, mode statique) publiée sous `/v2/` sur GitHub Pages,
à côté des pages actuelles qui restent en place jusqu'à la bascule.
Plan : voir le document « Plan de migration du site Scion vers Svelte ».

```sh
npm ci
npm run dev        # développement local
npm run check      # vérification des types
BASE_PATH=/scionTTRPG/v2 npm run build   # même construction que l'action GitHub
```

- `src/lib/supabase/client.ts` : client Supabase unique.
- `src/lib/prototype.ts` : comptes autorisés à ouvrir le prototype.
- `src/lib/data/` : chargement de Data Scion (étape 2).
