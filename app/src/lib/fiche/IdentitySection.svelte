<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import Choice from './Choice.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import { setRang } from './rules.ts';
	import type { RangTier } from './sections.ts';
	import { ORIGINES } from './sheet.ts';
	import { RANG_LABELS } from './types.ts';

	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
	}
	let { editor, lists }: Props = $props();
	const d = $derived(editor.data);

	interface Parent {
		nom: string;
		titre?: string;
		pantheon?: string;
		envolee?: string;
		vocations?: string[];
		spheres?: string[];
		magies?: string[];
	}
	/** Rang pas encore choisi : l'identité s'ouvre d'elle-même. */
	// svelte-ignore state_referenced_locally
	const fresh = !editor.data.rangTier && editor.editable;
	const fact = (label: string, value: string, color?: string): Fact[] => (value ? [{ label, value, color }] : []);

	const byName = (a: { nom: string }, b: { nom: string }) => a.nom.localeCompare(b.nom, 'fr');
	const parents = (list: string, key: 'pantheon' | 'envolee', group: string) =>
		((lists[list] ?? []) as unknown as Parent[]).filter((x) => x[key] === group).sort(byName);
	const option = (x: Parent) => ({ value: x.nom, label: x.titre ? `${x.nom} — ${x.titre}` : x.nom });

	// Le Panthéon du Mythos est réservé aux Seigneurs du Mythos.
	const pantheons = $derived(
		((lists.pantheons ?? []) as { nom: string; region?: string }[])
			.filter((p) => p.nom !== 'Mythos')
			.sort(byName)
			.map((p) => ({ value: p.nom, label: p.region ? `${p.nom} — ${p.region}` : p.nom }))
	);
	const envolees = $derived(((lists.envolees ?? []) as { nom: string }[]).toSorted(byName).map((e) => ({ value: e.nom })));

	const SWITCHES = [
		{ key: 'ichorDivin', label: 'Ichor Divin', color: '#55ad74', text: '#6fc48d' },
		{ key: 'titanide', label: 'Titanide', color: '#cf5b58', text: '#e07a77' },
		{ key: 'conscienceMythos', label: 'Conscience du Mythos', color: '#9a78e0', text: '#b79cf0' },
		{ key: 'heritierDraconique', label: 'Héritier Draconique', color: '#5a96d6', text: '#85b4e6' }
	] as const;

	const resume = $derived([
		[...fact('Joueur', d.joueur), ...fact('Personnage', d.personnage), ...fact('Origine', d.origine), ...fact('Rang', d.rangTier && RANG_LABELS[d.rangTier]), ...SWITCHES.filter((s) => d[s.key]).map((s) => ({ value: s.label, color: s.text }))]
	]);

	type Line = {
		when: (typeof SWITCHES)[number]['key'];
		title: string;
		list: string;
		by: 'pantheon' | 'envolee';
		group?: { key: 'divinitePantheon' | 'titanPantheon' | 'envolee'; label: string };
		name: 'diviniteNom' | 'titanNom' | 'seigneurMythos' | 'ancetreDraconique';
	};
	const LINES: Line[] = [
		{ when: 'ichorDivin', title: 'Divinité', list: 'divinites', by: 'pantheon', group: { key: 'divinitePantheon', label: 'Panthéon' }, name: 'diviniteNom' },
		{ when: 'titanide', title: 'Titan', list: 'titans', by: 'pantheon', group: { key: 'titanPantheon', label: 'Panthéon' }, name: 'titanNom' },
		{ when: 'conscienceMythos', title: 'Seigneur Mythos', list: 'divinites', by: 'pantheon', name: 'seigneurMythos' },
		{ when: 'heritierDraconique', title: 'Ancêtre Draconique', list: 'dragons', by: 'envolee', group: { key: 'envolee', label: 'Envolée' }, name: 'ancetreDraconique' }
	];

	function pickGroup(line: Line, value: string) {
		if (!line.group) return;
		d[line.group.key] = value;
		if (!parents(line.list, line.by, value).some((x) => x.nom === d[line.name])) d[line.name] = '';
	}
</script>

<Bloc id="identite" title="Identité et lignées" bare start={fresh} {resume}>
<div class="grid">
	<label class="field">Joueur <input type="text" bind:value={d.joueur} placeholder="Ton nom ou ton pseudo" /></label>
	<label class="field">Personnage <input type="text" bind:value={d.personnage} placeholder="Nom du Scion" /></label>
	<div class="field">Origine <Choice label="Origine" value={d.origine} options={ORIGINES.map((value) => ({ value }))} onpick={(v) => (d.origine = v)} /></div>
	<div class="field">
		Rang
		<Choice
			label="Rang"
			value={d.rangTier}
			options={Object.entries(RANG_LABELS).filter(([value]) => value).map(([value, label]) => ({ value, label }))}
			onpick={(v) => setRang(d, v as RangTier)}
		/>
	</div>
</div>

<div class="switches">
	{#each SWITCHES as s (s.key)}
		<button type="button" class="switch" role="switch" aria-checked={d[s.key]} style="--c: {s.color}" onclick={() => (d[s.key] = !d[s.key])}>
			<span class="knob" aria-hidden="true"></span>{s.label}
		</button>
	{/each}
</div>
</Bloc>

{#each LINES.filter((l) => d[l.when]) as line (line.title)}
	{const group = $derived(line.group ? d[line.group.key] : 'Mythos')}
	{const choices = $derived(group ? parents(line.list, line.by, group) : [])}
	{const chosen = $derived(choices.find((x) => x.nom === d[line.name]))}
	<Bloc id="lignee-{line.when}" title={line.title} bare start={fresh} resume={[[...(line.group ? fact(line.group.label, group, 'var(--acc)') : []), ...fact(line.title, d[line.name], 'var(--acc)')]]}>
		<div class="grid">
			{#if line.group}
				<div class="field">
					{line.group.label}
					<Choice
						label="{line.group.label}, {line.title}"
						value={group}
						accent
						options={line.by === 'envolee' ? envolees : pantheons}
						onpick={(v) => pickGroup(line, v)}
					/>
				</div>
			{/if}
			<div class="field">
				{line.title}
				<Choice
					label={line.title}
					value={d[line.name]}
					accent
					options={choices.map(option)}
					placeholder={group ? '— Choisir —' : `— Choisis d’abord : ${line.group?.label} —`}
					onpick={(v) => (d[line.name] = v)}
				/>
			</div>
		</div>
		{#if chosen}
			<p class="hint">
				Vocations : {chosen.vocations?.join(', ') || '—'}<br />
				{#if line.by === 'envolee'}Magies : {chosen.magies?.join(', ') || '—'}{:else}Sphères : {chosen.spheres?.join(', ') || '—'}{/if}
			</p>
		{/if}
	</Bloc>
{/each}

<style>
	.switches {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.switch {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		padding: 0 16px 0 12px;
		border-radius: 12px;
		border: 1px solid var(--line);
		background: none;
		color: var(--sub);
		font-size: 15px;
		cursor: pointer;
		transition:
			color 0.25s,
			border-color 0.25s;
	}
	.switch[aria-checked='true'] {
		color: var(--text);
		border-color: var(--c);
	}
	.switch:disabled {
		cursor: default;
	}
	.knob {
		width: 34px;
		height: 20px;
		border-radius: 10px;
		background: var(--dotoff);
		position: relative;
		transition: background-color 0.25s;
	}
	.knob::after {
		content: '';
		position: absolute;
		top: 3px;
		left: 3px;
		width: 14px;
		height: 14px;
		border-radius: 50%;
		background: var(--text);
		transition: transform 0.35s var(--ease-spring);
	}
	[aria-checked='true'] .knob {
		background: var(--c);
	}
	[aria-checked='true'] .knob::after {
		transform: translateX(14px);
	}
</style>
