<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import Choice from './Choice.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import Entry from './Entry.svelte';
	import Go from './Go.svelte';
	import { powerKey, themes } from './powers.ts';
	import RemoveButton from './RemoveButton.svelte';
	import Star from './Star.svelte';

	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
		ongoto: (section: string) => void;
	}
	let { editor, lists, ongoto }: Props = $props();
	const d = $derived(editor.data);

	const generic = $derived((lists.miracles ?? []).filter((m) => m.type === 'Miracle Générique'));
	const rules = $derived((lists.miracles ?? []).filter((m) => m.type !== 'Miracle Générique'));
	const mine = $derived(themes(d, lists));
	const cost = (type: string) => generic.find((m) => m.nom === type)?.cout;
</script>

<Bloc id="themes" title="Mes Thèmes" empty="Aucun Thème" resume={mine.map((t) => [{ label: t.sources.map((s) => s.label).join(', '), value: t.theme }])}>
	{#each mine as t (t.theme)}
		<div class="theme">
			<h3>{t.theme}</h3>
			{#each t.sources as s, i (i)}<Go to={s.section} {ongoto}>{s.label}</Go>{/each}
		</div>
	{:else}
		<p class="hint">Tes Thèmes viendront de tes Sphères, Reliques, Guides, Sanctuaires et Mutations.</p>
	{/each}
</Bloc>

<Bloc id="miracles" title="Mes Miracles" empty="Aucun Miracle personnel" resume={[d.miraclesPersonnels.filter((m) => m.nom).map((m) => ({ label: m.type, value: m.nom }))]}>
	{#each d.miraclesPersonnels as m, i (m)}
		<div class="entry own">
			<div class="top">
				<input class="plain" type="text" bind:value={m.nom} placeholder="Nom du Miracle" aria-label="Nom du Miracle" />
				<Star power={powerKey('Miracle', '', m.nom)} name={m.nom} />
				<RemoveButton what={m.nom || 'ce Miracle'} onremove={() => d.miraclesPersonnels.splice(i, 1)} />
			</div>
			<div class="field type">
				Type
				<Choice label="Type du Miracle {i + 1}" value={m.type} options={generic.map((g) => ({ value: String(g.nom) }))} onpick={(type) => (m.type = type)} />
			</div>
			{#if cost(m.type)}<p class="hint">Coût : {cost(m.type)}</p>{/if}
			<label class="field">Effet <textarea bind:value={m.effet}></textarea></label>
		</div>
	{:else}
		<p class="hint">Aucun Miracle personnel. Tu peux noter ici ceux que tu utilises souvent.</p>
	{/each}
	<button type="button" class="btn edit-only" onclick={() => d.miraclesPersonnels.push({ nom: '', type: '', effet: '' })}>Ajouter un Miracle</button>
</Bloc>

<Bloc id="miracles-generiques" title="Miracles Génériques" resume={[[{ label: `Référence : ${generic.length} types de Miracles et les règles` }]]}>
	{#each generic as m (m.nom)}
		<Entry closed name={String(m.nom)} facts={[['Coût', m.cout]]} texts={[['', m.effet]]} />
	{/each}
	<Entry closed name="Règles des Miracles" texts={rules.map((r): [string, unknown] => [String(r.nom), r.effet])} />
</Bloc>

<style>
	.theme {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 18px;
	}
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
	.type {
		max-width: 420px;
	}
</style>
