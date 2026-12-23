<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import Choice from './Choice.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import Entry from './Entry.svelte';
	import Go from './Go.svelte';
	import { codexOption, powerKey } from './powers.ts';

	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
		ongoto: (section: string) => void;
	}
	let { editor, lists, ongoto }: Props = $props();
	const d = $derived(editor.data);

	const domaines = $derived(d.domainesChoisis.filter((c) => c.name).map((c) => ({ value: c.name })));
	const ofDomaine = (domaine: string) =>
		(lists.techniques ?? []).filter((t) => t.domaine === domaine).map((t) => codexOption(t, { disabled: d.techniquesChoisies.some((x) => x.domaine === domaine && x.nom === t.nom) }));
</script>

<Bloc id="techniques" title="Techniques" empty="Aucune Technique" resume={[...new Set(d.techniquesChoisies.filter((t) => t.nom).map((t) => t.domaine))].map((domaine) => [{ label: domaine, value: d.techniquesChoisies.filter((t) => t.domaine === domaine && t.nom).map((t) => t.nom).join(', ') }])}>
	{#snippet aside()}<Go to="domaines" {ongoto}>Mes Domaines</Go>{/snippet}
	{#each d.techniquesChoisies as t, i (t)}
		{const row = $derived(lists.techniques?.find((x) => x.domaine === t.domaine && x.nom === t.nom))}
		<Entry
			codex={['techniques', t.domaine]}
			name={t.nom}
			power={powerKey('Technique', t.domaine, t.nom)}
			what={t.nom || 'cette Technique'}
			facts={[['Coût', row?.cout], ['Jet', row?.jetCompetence], ['Durée', row?.duree], ['Cible', row?.cible], ['Portée', row?.portee]]}
			texts={[['', row?.description]]}
			onremove={() => d.techniquesChoisies.splice(i, 1)}
		>
			{#snippet head()}
				<Choice label="Domaine de la Technique {i + 1}" value={t.domaine} options={domaines} placeholder="— Domaine —" onpick={(domaine) => { t.domaine = domaine; t.nom = ''; }} />
				<Choice label="Technique {i + 1}" value={t.nom} options={ofDomaine(t.domaine)} placeholder={t.domaine ? '— Technique —' : 'Choisis d’abord un Domaine'} disabled={!t.domaine} onpick={(nom) => (t.nom = nom)} />
			{/snippet}
		</Entry>
	{:else}
		<p class="hint">{domaines.length ? 'Aucune Technique.' : 'Choisis d’abord un Domaine : tes Techniques en dépendent.'}</p>
	{/each}
	{#if domaines.length}
		<button type="button" class="btn edit-only" onclick={() => d.techniquesChoisies.push({ domaine: domaines.length === 1 ? domaines[0].value : '', nom: '' })}>Ajouter une Technique</button>
	{/if}
</Bloc>
