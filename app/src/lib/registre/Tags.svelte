<script lang="ts">
	import { splitTags } from './registre.ts';

	/** Étiquettes et « Inconnu des PJ », communs à tout ce que le MJ crée. */
	let { e }: { e: { tags: string[]; cache: boolean } } = $props();
	// Le texte tel qu'il est tapé : la virgule qu'on vient d'écrire ne disparaît pas.
	// svelte-ignore state_referenced_locally
	let typed = $state(e.tags.join(', '));
</script>

<label class="field">Étiquettes, séparées par des virgules <input type="text" bind:value={typed} oninput={() => (e.tags = splitTags(typed))} autocomplete="off" /></label>
<label class="check"><input type="checkbox" bind:checked={e.cache} /> Inconnu des PJ</label>
