import type { Snippet } from 'svelte';

/** Ce que la page ajoute au « ⋯ » de la barre, sur téléphone : un seul menu par écran. */
export const pageMenu = $state<{ title: string; items: Snippet | null }>({ title: '', items: null });
