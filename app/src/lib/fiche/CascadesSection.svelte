<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import Entry from './Entry.svelte';
	import Go from './Go.svelte';
	import RemoveButton from './RemoveButton.svelte';
	import { dominionOf } from './powers.ts';
	import Reminder from './Reminder.svelte';
	import { newId } from './sheet.ts';

	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
		ongoto: (section: string) => void;
	}
	let { editor, lists, ongoto }: Props = $props();
	const d = $derived(editor.data);

	const groups = $derived([...new Set((lists.cascadescombat ?? []).map((r) => String(r.category)))].map((c): [string, string] => [c, c]));
	const mine = $derived(d.cascades.map((c) => ({ c, dominion: dominionOf(d, c.id) })));
</script>

<Bloc id="cascades" title="Cascades personnelles" empty="Aucune Cascade personnelle" resume={[d.cascades.filter((c) => c.nom).map((c) => ({ label: c.cout, value: c.nom }))]}>
	{#each mine as { c, dominion } (c.id)}
		{#if dominion}
			<Entry name={c.nom || 'Cascade'} tag={['Dominion', dominion, c.type].filter(Boolean).join(' · ')} facts={[['Coût', c.cout]]} texts={[['', c.effet]]}>
				<Go to="dominion" {ongoto}>Voir le Dominion</Go>
			</Entry>
		{:else}
			<div class="entry own">
				<div class="top">
					<input class="plain" type="text" bind:value={c.nom} placeholder="Nom de la Cascade" aria-label="Nom de la Cascade" />
					<RemoveButton what={c.nom || 'cette Cascade'} onremove={() => (d.cascades = d.cascades.filter((x) => x.id !== c.id))} />
				</div>
				<div class="grid">
					<label class="field">Type <input type="text" bind:value={c.type} /></label>
					<label class="field">Coût <input type="text" bind:value={c.cout} /></label>
				</div>
				<label class="field">Effet <textarea bind:value={c.effet}></textarea></label>
			</div>
		{/if}
	{:else}
		<p class="hint">Aucune Cascade personnelle.</p>
	{/each}
	<button type="button" class="btn edit-only" onclick={() => d.cascades.push({ id: newId('casc'), nom: '', type: '', cout: '', effet: '' })}>Ajouter une Cascade</button>
	<Reminder label="Cascades de Combat" rows={lists.cascadescombat} {groups} />
</Bloc>

<style>
	.own {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.top .plain {
		flex: 1 1 200px;
		width: auto;
	}
</style>
