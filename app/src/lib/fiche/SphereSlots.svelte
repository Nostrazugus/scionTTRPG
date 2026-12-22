<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Choice from './Choice.svelte';
	import CodexLink from './CodexLink.svelte';
	import Go from './Go.svelte';
	import { freeSpheres } from './powers.ts';
	import RemoveButton from './RemoveButton.svelte';
	import type { SphereTheme } from './sheet.ts';

	/** Sphères apportées par un Privilège ; elles s'ajoutent d'elles-mêmes à l'onglet Sphères & Dons. */
	interface Props {
		/** Noms seuls (Relique), ou avec leur Thème (Guide, Sanctuaire). */
		items: string[] | SphereTheme[];
		lists: ScionData['lists'];
		ongoto: (section: string) => void;
	}
	let { items, lists, ongoto }: Props = $props();
	const options = $derived(freeSpheres(lists));
	const nameOf = (s: string | SphereTheme) => (typeof s === 'string' ? s : s.name);
	const used = $derived(items.map(nameOf));

	function pick(i: number, name: string) {
		const s = items[i];
		if (typeof s === 'string') items[i] = name;
		else s.name = name;
	}
</script>

{#each items as s, i (i)}
	<div class="slot">
		<div class="pick"><Choice label="Sphère {i + 1}" value={nameOf(s)} options={options.map((o) => ({ ...o, disabled: used.includes(o.value) }))} placeholder="— Sphère —" onpick={(name) => pick(i, name)} /></div>
		<CodexLink tab="spheres" name={nameOf(s)} />
		{#if typeof s !== 'string'}<input class="plain" type="text" bind:value={s.theme} placeholder="Thème de la Sphère" aria-label="Thème, {s.name || `Sphère ${i + 1}`}" />{/if}
		<RemoveButton what={nameOf(s) || 'cette Sphère'} onremove={() => items.splice(i, 1)} />
	</div>
{/each}
{#if used.some(Boolean)}<Go to="sphere-dons" {ongoto}>Voir dans Sphères & Dons</Go>{/if}

<style>
	.slot {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.pick,
	.plain {
		flex: 1 1 200px;
		width: auto;
		min-width: 0;
	}
</style>
