<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import Choice from './Choice.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import Entry from './Entry.svelte';
	import Go from './Go.svelte';
	import { addDominion, dominionChoices, removeDominion, sphereItems } from './powers.ts';
	import RemoveButton from './RemoveButton.svelte';

	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
		ongoto: (section: string) => void;
	}
	let { editor, lists, ongoto }: Props = $props();
	const d = $derived(editor.data);

	const active = $derived(Object.keys(d.dominionSpheres).filter((n) => d.dominionSpheres[n]?.active));
	const spheres = $derived(new Set(sphereItems(d, lists).map((i) => i.name)));
	const choices = $derived(dominionChoices(d, lists).map((value) => ({ value })));
</script>

<Bloc id="dominions" title="Dominions" empty="Aucun Dominion" help="Une Sphère élevée en Dominion ajoute ses Cascades à ton onglet Cascades. Si tu retires le Dominion, elles partent avec lui." resume={[active.map((value) => ({ value }))]}>
	{#if choices.length}
		<div class="pick edit-only"><Choice label="Élever une Sphère en Dominion" value="" options={choices} placeholder="— Élever une Sphère —" onpick={(name) => name && addDominion(d, lists, name)} /></div>
	{:else if !active.length}
		<p class="hint">Aucune de tes Sphères ne peut devenir un Dominion pour l’instant.</p>
	{/if}
</Bloc>

{#each active as name (name)}
	{const row = $derived(lists.dominion?.find((x) => x.sphere === name))}
	{const cascades = $derived(d.cascades.filter((c) => d.dominionSpheres[name].cascadeRefs?.includes(c.id)))}
	<Bloc id="dominion-{name}" title={name} empty="Aucune Cascade" resume={[cascades.length ? [{ label: 'Cascades', value: cascades.map((c) => c.nom).join(', ') }] : []]}>
		{#snippet aside()}<RemoveButton what="le Dominion {name} et ses Cascades" onremove={() => removeDominion(d, name)} />{/snippet}
		{#if !spheres.has(name)}<p class="hint">Tu n’as plus cette Sphère. Le Dominion et ses Cascades sont gardés tant que tu ne les retires pas.</p>{/if}
		{#if Array.isArray(row?.miracles) && row.miracles.length}
			<h3>Miracles gratuits</h3>
			<ul>{#each row.miracles as m, i (i)}<li>{m}</li>{/each}</ul>
		{/if}
		{#if row?.succesCatastrophique}<Entry name="Succès catastrophique" texts={[['', row.succesCatastrophique]]} />{/if}
		{#if row?.echecMortel}<Entry name="Échec mortel" texts={[['', row.echecMortel]]} />{/if}
		{#each cascades as c (c.id)}
			<Entry name={c.nom} tag="Cascade" facts={[['Coût', c.cout]]} texts={[['', c.effet]]} />
		{/each}
		<Go to="cascades" {ongoto}>Voir mes Cascades</Go>
	</Bloc>
{/each}

<style>
	.pick {
		max-width: 420px;
	}
	ul {
		margin: 0;
		padding-left: 20px;
		max-width: 75ch;
		line-height: 1.55;
		color: var(--text2);
	}
	li + li {
		margin-top: 6px;
	}
</style>
