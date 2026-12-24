<script lang="ts">
	import type { SearchOptions } from './search.ts';

	/** Les réglages de la recherche, en toutes lettres. */
	let { options = $bindable() }: { options: SearchOptions } = $props();
	const TOGGLES: { key: keyof SearchOptions; label: string }[] = [
		{ key: 'wholeWord', label: 'Mot entier : « Eau » ne trouve pas « Beauté »' },
		{ key: 'matchCase', label: 'Respecter les majuscules' },
		{ key: 'matchAccents', label: 'Respecter les accents' },
		{ key: 'nameOnly', label: 'Chercher dans les noms seulement' }
	];
</script>

{#each TOGGLES as t (t.key)}
	<label><input type="checkbox" checked={options[t.key]} onchange={(e) => (options = { ...options, [t.key]: e.currentTarget.checked })} /> {t.label}</label>
{/each}

<style>
	label {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 40px;
		font-size: 0.9375rem;
		color: var(--text2);
		cursor: pointer;
	}
	input {
		width: 22px;
		height: 22px;
		flex-shrink: 0;
		margin: 0;
		accent-color: var(--acc);
	}
</style>
