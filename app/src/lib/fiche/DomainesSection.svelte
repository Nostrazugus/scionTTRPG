<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import Choice from './Choice.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import Entry from './Entry.svelte';
	import { codexOption, powerKey } from './powers.ts';

	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
	}
	let { editor, lists }: Props = $props();
	const d = $derived(editor.data);

	const options = $derived((lists.domaines ?? []).map((x) => codexOption(x, { disabled: d.domainesChoisis.some((c) => c.name === x.nom) })));
</script>

<Bloc id="domaines" title="Domaines" empty="Aucun Domaine" resume={[d.domainesChoisis.filter((c) => c.name).map((c) => ({ value: c.name }))]}>
	{#each d.domainesChoisis as c, i (c)}
		{const row = $derived(lists.domaines?.find((x) => x.nom === c.name))}
		<Entry
			closed
			codex={['domaines']}
			name={c.name}
			power={powerKey('Domaine', '', c.name)}
			what={c.name || 'ce Domaine'}
			facts={[['Technique Inhérente', row?.techInherenteNom]]}
			texts={[['', row?.techInherenteEffet], ['Charmes', row?.charmes], ['À propos du Domaine', row?.description]]}
			onremove={() => d.domainesChoisis.splice(i, 1)}
		>
			{#snippet head()}
				<Choice label="Domaine {i + 1}" value={c.name} {options} placeholder="— Domaine —" onpick={(name) => (c.name = name)} />
			{/snippet}
		</Entry>
	{:else}
		<p class="hint">Aucun Domaine.</p>
	{/each}
	<button type="button" class="btn edit-only" onclick={() => d.domainesChoisis.push({ name: '' })}>Ajouter un Domaine</button>
</Bloc>
