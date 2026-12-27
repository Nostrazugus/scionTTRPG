<script module lang="ts">
	import { getContext, setContext } from 'svelte';
	import type { SheetEditor } from './editor.svelte.ts';

	const KEY = Symbol('étoiles');
	/** À la racine de la fiche : ses pouvoirs portent une étoile. */
	export const setStars = (editor: () => SheetEditor | null) => setContext(KEY, editor);
</script>

<script lang="ts">
	/** Étoile d'un pouvoir : allumée, il figure en Mode séance. */
	let { power, name }: { power: string; name: string } = $props();
	const editor = getContext<(() => SheetEditor | null) | undefined>(KEY);
	const list = $derived(editor?.()?.data.pouvoirsSeance);
	const on = $derived(!!list?.includes(power));
	function toggle() {
		editor!()!.data.pouvoirsSeance = on ? list!.filter((x) => x !== power) : [...list!, power];
	}
	const label = $derived(on ? `Retirer ${name} du Mode séance` : `Montrer ${name} en Mode séance`);
</script>

{#if list && name}
	<button type="button" class={['star', { on }]} aria-pressed={on} aria-label={label} title={label} onclick={toggle}>{on ? '★' : '☆'}</button>
{/if}

<style>
	button {
		flex-shrink: 0;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		background: none;
		font-size: 1.375rem;
		line-height: 1;
		color: var(--sub);
		cursor: pointer;
	}
	button:hover,
	.on {
		color: var(--acc);
	}
	button:disabled {
		cursor: default;
	}
</style>
