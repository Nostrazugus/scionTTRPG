<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import Choice from './Choice.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import Entry from './Entry.svelte';
	import { codexOption, powerKey } from './powers.ts';
	import { COMPETENCES } from './sheet.ts';
	import { removeAnswers } from './xp.ts';

	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
	}
	let { editor, lists }: Props = $props();
	const d = $derived(editor.data);

	const info = (nom: string) => lists.transformations?.find((t) => t.nom === nom);
	const options = $derived((lists.transformations ?? []).map((t) => codexOption(t, { disabled: d.transformationsDraconiques.some((x) => x.nom === t.nom) })));
</script>

<Bloc id="transformations" title="Transformations Draconiques" empty="Aucune Transformation" resume={[d.transformationsDraconiques.filter((t) => t.nom).map((t) => ({ label: t.transformationDefinitiveCheck ? 'Définitive' : '', value: t.nom }))]}>
	{#each d.transformationsDraconiques as t, i (t)}
		{const row = $derived(info(t.nom))}
		<Entry
			codex={['transformations']}
			name={t.nom}
			power={powerKey('Transformation', '', t.nom)}
			what={t.nom || 'cette Transformation'}
			facts={[['Coût', row?.cout]]}
			texts={[['', row?.description], ['Transformation', row?.transformation]]}
			onremove={() => d.transformationsDraconiques.splice(i, 1)}
			answers={() => removeAnswers(d, (e) => e.kind === 'transformation' && e.nom === t.nom, () => d.transformationsDraconiques.splice(i, 1))}
		>
			{#snippet head()}
				<Choice label="Transformation {i + 1}" value={t.nom} {options} placeholder="— Transformation —" onpick={(nom) => (t.nom = nom)} />
			{/snippet}
			{#if row?.competenceTalentueuse || t.competenceTalentueuse}
				<div class="field skill">
					Compétence talentueuse
					<Choice label="Compétence talentueuse, {t.nom}" value={t.competenceTalentueuse} options={COMPETENCES.map(([, value]) => ({ value }))} onpick={(name) => (t.competenceTalentueuse = name)} />
				</div>
			{/if}
			{#if t.nom}
				<div class="definitive">
					<button type="button" class={['tick', { on: t.transformationDefinitiveCheck }]} aria-label="Transformation définitive, {t.nom}" aria-pressed={!!t.transformationDefinitiveCheck} onclick={() => (t.transformationDefinitiveCheck = !t.transformationDefinitiveCheck)}></button>
					Transformation définitive
				</div>
			{/if}
		</Entry>
	{:else}
		<p class="hint">Aucune Transformation.</p>
	{/each}
	<button type="button" class="btn edit-only" onclick={() => d.transformationsDraconiques.push({ nom: '', competenceTalentueuse: '', transformationDefinitiveCheck: false })}>Ajouter une Transformation</button>
</Bloc>

<style>
	.skill {
		max-width: 320px;
	}
	.definitive {
		display: flex;
		align-items: center;
		gap: 4px;
		margin-left: -10px;
		color: var(--text2);
	}
</style>
