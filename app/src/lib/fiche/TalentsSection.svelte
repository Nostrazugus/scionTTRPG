<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import Choice from './Choice.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import Entry from './Entry.svelte';
	import Go from './Go.svelte';
	import NameList from './NameList.svelte';
	import { byText, codexOption, knownVocations, linkedTalents, powerKey } from './powers.ts';
	import { COMPETENCES } from './sheet.ts';
	import { removeAnswers } from './xp.ts';

	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
		ongoto: (section: string) => void;
	}
	let { editor, lists, ongoto }: Props = $props();
	const d = $derived(editor.data);

	const linked = $derived(linkedTalents(d, lists));
	const own = $derived(linked.filter((t) => t.section !== 'royaumes'));
	const royaumes = $derived(linked.filter((t) => t.section === 'royaumes'));
	/** Une ligne par Vocation, Voie ou Domaine. */
	const byGroup = (list: { nom: string; group: string }[]): Fact[][] =>
		[...new Set(list.filter((t) => t.nom).map((t) => t.group))].map((g) => [{ label: g, value: list.filter((t) => t.group === g && t.nom).map((t) => t.nom).join(', ') }]);
	const info = (t: { nom: string; group: string; surnat: boolean }) =>
		t.surnat ? lists.talentsSurnat?.find((x) => x.nom === t.nom && x.voie === t.group) : lists.talents?.find((x) => x.nom === t.nom && x.vocation === t.group);

	const drop = (t: { nom: string; group: string }) => (d.talentsAchetes = d.talentsAchetes.filter((x) => x.nom !== t.nom || x.vocation !== t.group));

	const voies = $derived([...new Set((lists.talentsSurnat ?? []).map((t) => String(t.voie)))].sort(byText).map((value) => ({ value })));
	const ofVoie = (voie: string) =>
		(lists.talentsSurnat ?? []).filter((t) => t.voie === voie).map((t) => codexOption(t));

	const known = $derived(knownVocations(d));
	const echelle = $derived((lists.talentsDraconiques ?? []).filter((t) => known.has(String(t.vocation))));
</script>

{#snippet talent(t: (typeof linked)[0])}
	{const row = $derived(info(t))}
	<Entry
		codex={t.surnat ? ['surnat', t.group] : ['talents', t.group]}
		name={t.nom}
		tag={[t.group, row?.niveau === 'Immortel' && 'Immortel', t.from].filter(Boolean).join(' · ')}
		power={powerKey('Talent', t.group, t.nom)}
		facts={[['Coût', row?.cout], ['Choc de Volontés', row?.chocVolonte]]}
		texts={[['', row?.description]]}
		onremove={t.section === 'achat' ? () => drop(t) : undefined}
		answers={() => removeAnswers(d, (e) => e.kind === 'talent' && e.vocation === t.group && e.nom === t.nom, () => drop(t))}
	>
		{#if row?.competenceTalentueuse === 'Oui' || d.talentSkillChoices[t.nom]}
			<div class="field skill">
				Compétence talentueuse
				<Choice
					label="Compétence talentueuse, {t.nom}"
					value={d.talentSkillChoices[t.nom] ?? ''}
					options={COMPETENCES.map(([, value]) => ({ value }))}
					onpick={(name) => (d.talentSkillChoices[t.nom] = name)}
				/>
			</div>
		{/if}
	</Entry>
{/snippet}

<Bloc id="talents" title="Talents de Vocation" empty="Aucun Talent" resume={byGroup(own)}>
	{#snippet aside()}<Go to="chemins-vocations" {ongoto}>Les choisir dans Vocations</Go>{/snippet}
	{#each own as t, i (i)}
		{@render talent(t)}
	{:else}
		<p class="hint">Aucun Talent pour l’instant : ils se choisissent avec tes Vocations.</p>
	{/each}
</Bloc>

{#if royaumes.length}
	<Bloc id="talents-royaume" title="Talents de Royaume" resume={byGroup(royaumes)}>
		{#each royaumes as t, i (i)}
			{@render talent(t)}
		{/each}
	</Bloc>
{/if}

<Bloc id="talents-surnaturels" title="Talents Surnaturels" empty="Aucun Talent Surnaturel" resume={byGroup(d.talentsSurnatAjoutes.map((t) => ({ nom: t.nom, group: t.voie })))}>
	{#each d.talentsSurnatAjoutes as t, i (t)}
		{const row = $derived(info({ nom: t.nom, group: t.voie, surnat: true }))}
		<Entry
			codex={['surnat', t.voie]}
			name={t.nom}
			power={powerKey('Talent', t.voie, t.nom)}
			what={t.nom || 'ce Talent'}
			facts={[['Niveau', row?.niveau], ['Coût', row?.cout], ['Choc de Volontés', row?.chocVolonte]]}
			texts={[['', row?.description]]}
			onremove={() => d.talentsSurnatAjoutes.splice(i, 1)}
		>
			{#snippet head()}
				<Choice label="Voie {i + 1}" value={t.voie} options={voies} placeholder="— Voie —" onpick={(voie) => { t.voie = voie; t.nom = ''; }} />
				<Choice label="Talent Surnaturel {i + 1}" value={t.nom} options={ofVoie(t.voie)} placeholder={t.voie ? '— Talent —' : 'Choisis d’abord une Voie'} disabled={!t.voie} onpick={(nom) => (t.nom = nom)} />
			{/snippet}
		</Entry>
	{:else}
		<p class="hint">Aucun Talent Surnaturel.</p>
	{/each}
	<button type="button" class="btn edit-only" onclick={() => d.talentsSurnatAjoutes.push({ voie: '', nom: '' })}>Ajouter un Talent Surnaturel</button>
</Bloc>

{#if d.heritierDraconique}
	<Bloc id="talents-echelle" title="Talents d’Échelle" empty="Aucun Talent d’Échelle" help="Proposés d’après tes Vocations et celles de tes Guides." resume={[d.talentsEchelle.filter((t) => t.nom).map((t) => ({ value: t.nom }))]}>
		<NameList bind:items={d.talentsEchelle} rows={echelle} what="Talent d’Échelle" codex={['talentsdraconiques', 'vocation']} label={(r) => `${r.nom} (${r.vocation})`} />
	</Bloc>
{/if}

<style>
	.skill {
		max-width: 320px;
	}
</style>
