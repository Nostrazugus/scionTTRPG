<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import Choice from './Choice.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import { openTalents } from './powers.ts';
	import { applyChemins, competenceTaken, samePriority, shortChemin, type CompField } from './rules.ts';
	import { CHEMINS, COMPETENCES } from './sheet.ts';
	import VocationField from './VocationField.svelte';

	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
	}
	let { editor, lists }: Props = $props();
	const d = $derived(editor.data);

	const FIELDS: CompField[] = ['comp1', 'comp2', 'comp3'];
	const list = (names: string[]): Fact[] => (names.some(Boolean) ? [{ value: names.filter(Boolean).join(', ') }] : []);
	const PRIORITIES = [
		{ value: '1', label: '1 (3 points)' },
		{ value: '2', label: '2 (2 points)' },
		{ value: '3', label: '3 (1 point)' }
	];
</script>

<Bloc id="vocations" title="Vocations" empty="Aucune Vocation choisie"
	help="Ta première Vocation doit être l’une de celles de ton parent. Chaque niveau donne un Talent ; un Talent Immortel compte pour deux niveaux."
	resume={d.vocations.slice(0, 3).map((v) => (v.name ? [{ label: v.name, value: v.level, strong: true, color: 'var(--acc2)' }, ...list(openTalents(v, lists))] : []))}
>
	<div class="blocks">
		{#each { length: 3 }, i (i)}
			<div class="block">
				<VocationField vocation={d.vocations[i]} label="Vocation {i + 1}" {lists} />
			</div>
		{/each}
	</div>
</Bloc>

<Bloc id="chemins" title="Chemins" empty="Aucun Chemin rempli"
	help="Pour chaque Chemin : une priorité, trois Compétences et une Condition. L’invoquer donne une Amélioration de +2 : la première fois est gratuite, la seconde vaut un avertissement, la troisième déclenche la Condition."
	resume={CHEMINS.filter((c) => !c.onlyIf || d[c.onlyIf]).map((def) => {
		const c = d.chemins[def.key];
		const more = [...(c.priorite ? [{ label: 'Priorité', value: c.priorite }] : []), ...list(FIELDS.map((f) => c[f]))];
		return c.nom || more.length ? [{ label: shortChemin(def.title), value: c.nom }, ...more] : [];
	})}
>
	{#each samePriority(d) as same (same.priorite)}
		<p class="same" role="status">{same.chemins.join(' et ')} ont la même priorité ({same.priorite}). Le livre classe les Chemins en 1, 2 et 3.</p>
	{/each}
	<div class="blocks">
		{#each CHEMINS.filter((c) => !c.onlyIf || d[c.onlyIf]) as def (def.key)}
			{const c = $derived(d.chemins[def.key])}
			<div class="block">
				<h3>{def.title}</h3>
				<label class="field">Nom <input type="text" bind:value={c.nom} placeholder="Nom du Chemin" /></label>
				<div class="field">
					Priorité
					<Choice label="Priorité, {def.title}" value={String(c.priorite ?? '')} options={PRIORITIES} onpick={(p) => { c.priorite = p; applyChemins(d); }} />
				</div>
				<div class="field">
					Compétences
					{#each FIELDS as f, i (f)}
						<Choice
							label="Compétence {i + 1}, {def.title}"
							value={c[f]}
							placeholder="— Compétence {i + 1} —"
							options={COMPETENCES.map(([, value]) => ({ value, disabled: competenceTaken(d, def.key, f, value) }))}
							onpick={(name) => { c[f] = name; applyChemins(d); }}
						/>
					{/each}
				</div>
				<label class="field">Condition <input type="text" bind:value={c.condNom} placeholder="Nom de la Condition" /></label>
				<label class="field">Description <textarea bind:value={c.condDesc} placeholder="Son effet"></textarea></label>
				<label class="field">Résolution <input type="text" bind:value={c.condResolution} placeholder="Comment elle se résout" /></label>
			</div>
		{/each}
	</div>
</Bloc>

<style>
	.same {
		color: var(--bad);
	}
	.blocks {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		row-gap: 28px;
	}
	.block + .block:not(:nth-child(3n + 1)) {
		padding-left: 24px;
		border-left: 1px solid var(--rule);
	}
	.block:not(:nth-child(3n)) {
		padding-right: 24px;
	}
	.block {
		--rule: color-mix(in srgb, var(--acc) 62%, var(--bg));
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
	}
	h3 {
		font-size: 1.25rem;
		color: var(--text);
	}
	@media (max-width: 960px) {
		.blocks {
			grid-template-columns: minmax(0, 1fr);
			row-gap: 24px;
		}
		.blocks > .block {
			padding-inline: 0;
		}
		.block + .block:not(:nth-child(3n + 1)),
		.block + .block {
			padding: 24px 0 0;
			border-left: 0;
			border-top: 1px solid var(--rule);
		}
	}
</style>
