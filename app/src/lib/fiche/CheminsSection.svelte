<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import Choice from './Choice.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import { applyChemins, competenceTaken, levelAfterClick, openTalentSlots, type CompField } from './rules.ts';
	import { CHEMINS, COMPETENCES } from './sheet.ts';

	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
	}
	let { editor, lists }: Props = $props();
	const d = $derived(editor.data);

	/** Vocation → ses Talents. */
	const talents = $derived.by(() => {
		const out = new Map<string, { nom: string; immortal: boolean }[]>();
		for (const t of lists.talents ?? []) {
			const v = String(t.vocation ?? '');
			if (v) out.set(v, [...(out.get(v) ?? []), { nom: String(t.nom), immortal: t.niveau === 'Immortel' }]);
		}
		return out;
	});
	const vocations = $derived([...talents.keys()].sort((a, b) => a.localeCompare(b, 'fr')).map((value) => ({ value })));

	function pickVocation(i: number, name: string) {
		const v = d.vocations[i];
		const list = talents.get(name) ?? [];
		v.name = name;
		v.talents = v.talents.map((t) => (list.some((x) => x.nom === t) ? t : ''));
	}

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
	resume={d.vocations.slice(0, 3).map((v) => (v.name ? [{ label: v.name, value: v.level, strong: true, color: 'var(--acc2)' }, ...list(openTalentSlots(v, (t) => !!talents.get(v.name)?.some((x) => x.nom === t && x.immortal)).map((i) => v.talents[i]))] : []))}
>
	<div class="blocks">
		{#each { length: 3 }, i (i)}
			{const v = $derived(d.vocations[i])}
			{const list = $derived(talents.get(v.name) ?? [])}
			<div class="block">
				<Choice label="Vocation {i + 1}" value={v.name} options={vocations} placeholder="— Vocation —" onpick={(name) => pickVocation(i, name)} />
				<div class="levels" role="group" aria-label="Niveau de la Vocation {i + 1}">
					{#each [1, 2, 3, 4, 5] as pos (pos)}
						<button type="button" class={{ on: pos <= v.level }} aria-label="Niveau {pos}" aria-pressed={pos <= v.level} onclick={() => (v.level = levelAfterClick(v.level, pos))}></button>
					{/each}
				</div>
				{#if v.name}
					{#each openTalentSlots(v, (t) => list.some((x) => x.nom === t && x.immortal)) as slot (slot)}
						<div class="field">
							Talent, niveau {slot + 1}
							<Choice
								label="Talent {slot + 1} de {v.name}"
								value={v.talents[slot]}
								options={list.map((t) => ({ value: t.nom, label: t.immortal ? `${t.nom} (Immortel)` : t.nom }))}
								onpick={(name) => (v.talents[slot] = name)}
							/>
						</div>
					{/each}
				{/if}
			</div>
		{/each}
	</div>
</Bloc>

<Bloc id="chemins" title="Chemins" empty="Aucun Chemin rempli"
	help="Pour chaque Chemin : une priorité, trois Compétences et une Condition. L’invoquer donne une Amélioration de +2 : la première fois est gratuite, la seconde vaut un avertissement, la troisième déclenche la Condition."
	resume={CHEMINS.filter((c) => !c.onlyIf || d[c.onlyIf]).map((def) => {
		const c = d.chemins[def.key];
		const more = [...(c.priorite ? [{ label: 'Priorité', value: c.priorite }] : []), ...list(FIELDS.map((f) => c[f]))];
		return c.nom || more.length ? [{ label: def.title.replace(/^Chemin (de |du |d')?/, ''), value: c.nom }, ...more] : [];
	})}
>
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
		font-size: 20px;
		color: var(--text);
	}
	.levels {
		display: flex;
		margin-left: -8px;
	}
	.levels button {
		width: 40px;
		height: 44px;
		padding: 0;
		border: 0;
		background: none;
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	.levels button::before {
		content: '';
		width: 22px;
		height: 22px;
		border-radius: 50%;
		border: 1.5px solid var(--line2);
		transition:
			background-color 0.25s,
			transform 0.35s var(--ease-spring);
	}
	.levels button:active::before {
		transform: scale(1.3);
	}
	.levels .on::before {
		background: var(--acc);
		border-color: var(--acc);
	}
	.levels button:disabled {
		cursor: default;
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
