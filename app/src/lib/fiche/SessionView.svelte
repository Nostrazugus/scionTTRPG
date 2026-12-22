<script lang="ts">
	import type { TableRow } from '#lib/supabase/tables.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import { TRAITS, traitName, traitValue, type Trait } from './dice.ts';
	import { tray } from './dice.svelte.ts';
	import type { SheetEditor } from './editor.svelte.ts';
	import HealthTrack from './HealthTrack.svelte';
	import { divineDiceOpen, segmentSize, segmentTypes } from './rules.ts';
	import Stepper from './Stepper.svelte';

	/** Ce qui sert en jeu, sur un seul écran, téléphone d'abord. Le reste de la fiche attend dans « Fiche complète ». */
	let { editor, table }: { editor: SheetEditor; table: TableRow | null } = $props();
	const d = $derived(editor.data);

	const STATS = [['initiative', 'Initiative'], ['mouvement', 'Mouvement'], ['defense', 'Défense']] as const;
	const LEVELS = [
		['legendTotal', 'legendSpent', 'Légende', 'var(--acc)'],
		['mythosTotal', 'mythosSpent', 'Conscience', '#b9a0ee'],
		['heritageTotal', 'heritageSpent', 'Héritage', '#8bb8e6']
	] as const;
	const levels = $derived(LEVELS.filter(([total], i) => d[total] && (!i || (i === 1 ? d.conscienceMythos : d.heritierDraconique))));
	const active = $derived(d.conditions.filter((c) => c.check));
	const arms = $derived(d.armes.filter((a) => a.equipe));
	const cascades = $derived(d.cascades.filter((c) => c.nom));
	const chosen = (t: Trait) => tray.open && tray.slots.some((s) => s?.kind === t.kind && s.key === t.key);

	/* Résumés, une fois les blocs repliés. */
	const health = $derived(d.formes.map((f): Fact[] => f.segments.map((s, i) => ({ label: s.nom || f.nom || `Segment ${i + 1}`, value: `${segmentTypes(f).reduce((n, t) => n + s.marks[t].slice(0, segmentSize(f, t)).filter((m) => !m.checked).length, 0)} cases libres` }))));
	const wounds = $derived(active.map((c): Fact => ({ value: c.name || 'Condition sans nom', box: c.blessure ? '#cf5b58' : 'var(--acc)' })));
	const resources = $derived([
		STATS.map(([k, l]): Fact => ({ label: l, value: d[k] || 0, strong: true })),
		levels.map(([t, s, l, color]): Fact => ({ label: l, value: d[t] - d[s], strong: true, color }))
	]);
	const known = (kind: Trait['kind']) => TRAITS[kind].filter((t) => traitValue(d, t)).map((t): Fact => ({ label: traitName(t), value: traitValue(d, t), strong: true, color: 'var(--acc2)' }));
</script>

{#snippet traits(kind: Trait['kind'])}
	<div class={['traits', kind]}>
		{#each TRAITS[kind] as t (t.key)}
			{const v = $derived(traitValue(d, t))}
			<button type="button" class={{ on: chosen(t), zero: !v }} onclick={() => tray.pick(t)}>
				<span>{traitName(t)}{#if t.kind === 'comp' && d.comp[t.key].spec}<small>{d.comp[t.key].spec}</small>{/if}</span><b>{v}</b>
			</button>
		{/each}
	</div>
{/snippet}

<div class="session">
	<div class="col">
		<Bloc id="seance-sante" resume={[...health, wounds]} title="Santé">
			{#each d.formes as f (f)}
				{#each f.segments as s, i (s)}
					{#if d.formes.length > 1 || f.segments.length > 1}<h3>{[d.formes.length > 1 && f.nom, s.nom || `Segment ${i + 1}`].filter(Boolean).join(' · ')}</h3>{/if}
					<HealthTrack {editor} forme={f} segment={s} />
				{/each}
			{:else}
				<p class="hint">Aucune Barre de Vie. Ajoute une Forme dans l’onglet Combat.</p>
			{/each}
			{#each active as c (c)}
				<div class="condition">
					<b class={{ wound: c.blessure }}>{c.name || 'Condition sans nom'}</b>
					{#if c.effet}<p>{c.effet}</p>{/if}
				</div>
			{/each}
		</Bloc>
		<Bloc id="seance-ressources" resume={resources} title="Ressources">
			<dl class="stats">
				{#each STATS as [key, l] (key)}<div><dt>{l}</dt><dd>{d[key] || 0}</dd></div>{/each}
			</dl>
			{#each levels as [total, spent, l, color] (l)}
				<Stepper label={l} note="Disponible sur {d[total]}" value={d[total] - d[spent]} max={d[total]} {color} onpick={(v) => (d[spent] = d[total] - v)} />
			{/each}
			{#if divineDiceOpen(d)}<Stepper label="Dés Divins" value={d.desDivins} max={10} color="#6fc48d" onpick={(v) => (d.desDivins = v)} />{/if}
			{#if table}
				<dl class="stats two">
					<div><dt>Momentum</dt><dd style="color: var(--acc)">{table.momentum ?? 0}</dd></div>
					<div><dt>Dés Collatéraux</dt><dd style={table.collateraux ? 'color: #e07a77' : undefined}>{table.collateraux ?? 0}</dd></div>
				</dl>
			{:else}
				<Stepper label="Momentum" value={d.momentum} max={10} color="var(--acc)" onpick={(v) => (d.momentum = v)} />
				<Stepper label="Dés Collatéraux" value={d.desCollateraux} max={10} color="#e07a77" onpick={(v) => (d.desCollateraux = v)} />
			{/if}
		</Bloc>
	</div>
	<div class="col">
		<Bloc id="seance-attributs" resume={[known('attr')]} title="Attributs">{@render traits('attr')}</Bloc>
		<Bloc id="seance-competences" resume={[known('comp')]} title="Compétences">{@render traits('comp')}</Bloc>
	</div>
	<div class="col">
		<Bloc id="seance-armes" resume={[arms.map((a) => ({ value: a.nom || 'Arme sans nom' }))]} title="Armes équipées">
			{#each arms as a (a)}
				<div class="item"><b>{a.nom || 'Arme sans nom'}</b><p>{[a.portee && `Portée ${String(a.portee).toLowerCase()}`, ...a.etiquettes].filter(Boolean).join(' · ')}</p></div>
			{:else}<p class="hint">Aucune Arme équipée.</p>{/each}
		</Bloc>
		<Bloc id="seance-cascades" resume={[cascades.map((c) => ({ value: c.nom }))]} title="Cascades">
			{#each cascades as c (c)}
				<details class="item">
					<summary><b>{c.nom}</b><span>{c.cout} <i aria-hidden="true">⌄</i></span></summary>
					<p>{c.effet || 'Pas de description.'}</p>
				</details>
			{:else}<p class="hint">Aucune Cascade sur la fiche.</p>{/each}
		</Bloc>
	</div>
</div>

<style>
	.session {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		align-items: start;
		gap: 20px;
	}
	.col {
		display: flex;
		flex-direction: column;
		gap: 20px;
		min-width: 0;
	}
	h3 {
		font-size: 16px;
	}
	p {
		margin: 4px 0 0;
		font-size: 14px;
		line-height: 1.5;
		color: var(--sub);
	}
	b {
		font-weight: 500;
		color: var(--text);
	}
	.condition {
		padding-left: 12px;
		border-left: 1px solid var(--acc);
	}
	.condition:has(.wound) {
		border-color: #cf5b58;
	}
	.wound {
		color: #e07a77;
	}
	.stats {
		margin: 0;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 8px;
		text-align: center;
	}
	.stats.two {
		grid-template-columns: repeat(2, 1fr);
	}
	.stats div {
		padding: 10px 4px;
		border: 1px solid var(--line);
		border-radius: 14px;
	}
	dt {
		font-size: 13px;
		color: var(--sub);
	}
	dd {
		margin: 0;
		font: 400 28px var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--text);
	}
	.traits {
		display: grid;
		gap: 6px;
	}
	.traits.attr {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
	.traits button {
		min-height: 44px;
		padding: 4px 12px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: none;
		font-size: 15px;
		text-align: left;
		color: var(--text);
		cursor: pointer;
	}
	.traits.attr button {
		flex-direction: column;
		justify-content: center;
		gap: 0;
		padding-inline: 2px;
		font-size: 14px;
	}
	.traits small {
		display: block;
		font-size: 13px;
		color: var(--sub);
	}
	.traits b {
		font: 400 22px var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--acc2);
	}
	.traits .zero,
	.traits .zero b {
		color: var(--muted);
	}
	.traits :is(button:hover, .on) {
		border-color: var(--acc);
	}
	.item + .item {
		padding-top: 12px;
		border-top: 1px solid var(--line);
	}
	summary {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		min-height: 44px;
		cursor: pointer;
		list-style: none;
	}
	summary span {
		flex-shrink: 0;
		max-width: 50%;
		font-size: 14px;
		color: var(--acc2);
	}
	i {
		display: inline-block;
		margin-left: 6px;
		font-style: normal;
		color: var(--sub);
		transition: transform 0.2s;
	}
	[open] i {
		transform: rotate(180deg);
	}
	@media (max-width: 1100px) {
		.session {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (max-width: 760px) {
		.session,
		.col {
			gap: 14px;
		}
		.session {
			grid-template-columns: minmax(0, 1fr);
		}
		.traits.comp {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.traits.comp button {
			font-size: 14px;
			padding-inline: 10px;
		}
	}
</style>
