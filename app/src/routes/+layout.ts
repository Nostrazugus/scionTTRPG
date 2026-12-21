// Site 100 % statique : chaque page est générée à la construction,
// les données (Supabase, Data Scion) sont lues dans le navigateur.
export const prerender = true;
export const ssr = false;
export const trailingSlash = 'always';
