<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import Choice from './Choice.svelte';
	import CodexLink from './CodexLink.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import Entry from './Entry.svelte';
	import NameList from './NameList.svelte';
	import { codexOption } from './powers.ts';
	import RemoveButton from './RemoveButton.svelte';

	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
	}
	let { editor, lists }: Props = $props();
	const d = $derived(editor.data);

	const SPELL: [string, string][] = [['Coût', 'cout'], ['Durée', 'duree'], ['Cible', 'cible']];
	const magie = (nom: string) => lists.drakemagic?.find((m) => m.nom === nom);
	const spells = (nom: string) => (lists.drakespells ?? []).filter((s) => s.magie === nom);
	const signature = $derived(String(lists.envolees?.find((e) => e.nom === d.envolee)?.magieSignature ?? ''));
	const names = (sorts: { nom: string }[]): Fact[][] => [sorts.filter((x) => x.nom).map((x) => ({ value: x.nom }))];
	const free = $derived((lists.drakemagic ?? []).filter((m) => !m.envolee).map((m) => codexOption(m, { disabled: d.magiesDraconiques.some((x) => x.nom === m.nom) })));
</script>

<Bloc id="magie-signature" title={signature || 'Magie Signature'} empty="Aucun Sort" resume={names(d.magieSignatureSorts)}>
	{#if signature}
		<p class="hint">Magie Signature de ton Envolée, {d.envolee}.</p>
		<Entry name="Présentation" texts={[['', magie(signature)?.description]]} />
		<NameList bind:items={d.magieSignatureSorts} rows={spells(signature)} what="Sort" codex={['sorts', 'magie']} facts={SPELL} />
	{:else}
		<p class="hint">Elle apparaît dès que ton Ancêtre Draconique est choisi dans « Identité et lignées ».</p>
	{/if}
</Bloc>

{#each d.magiesDraconiques as m, i (m)}
	{#snippet pick()}
		<div class="pick">
			<Choice label="Magie {i + 1}" value={m.nom} options={free} placeholder="— Magie —" onpick={(nom) => { m.nom = nom; m.sorts = []; }} />
		</div>
		<CodexLink tab="drakemagic" name={m.nom} />
		<RemoveButton what={m.nom ? `${m.nom} et ses Sorts` : 'cette Magie'} onremove={() => d.magiesDraconiques.splice(i, 1)} />
	{/snippet}
	<Bloc id="magie-{m.nom || i}" title={m.nom || 'Nouvelle Magie'} empty="Aucun Sort" head={pick} resume={names(m.sorts)}>
		{#if m.nom}
			<p class="hint edit-only">Changer de Magie efface les Sorts choisis dessous.</p>
			<Entry name="Présentation" texts={[['', magie(m.nom)?.description]]} />
			<NameList bind:items={m.sorts} rows={spells(m.nom)} what="Sort" codex={['sorts', 'magie']} facts={SPELL} />
		{/if}
	</Bloc>
{/each}
<button type="button" class="btn edit-only" onclick={() => d.magiesDraconiques.push({ nom: '', sorts: [] })}>Ajouter une Magie Draconique</button>

<style>
	.pick {
		flex: 1 1 200px;
		min-width: 0;
	}
	.btn {
		align-self: flex-start;
	}
</style>
