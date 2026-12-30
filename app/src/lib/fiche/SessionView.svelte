<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import type { TableRow } from '#lib/supabase/tables.ts';
	import Axis from './Axis.svelte';
	import Bloc, { type Fact } from './Bloc.svelte';
	import { DEED_STATES, deeds, virtueAxes } from './deeds.ts';
	import { TRAITS, traitName, traitValue, type Trait } from './dice.ts';
	import { tray } from './dice.svelte.ts';
	import { specsOf } from './effects.ts';
	import type { SheetEditor } from './editor.svelte.ts';
	import HealthTrack from './HealthTrack.svelte';
	import { allPowers } from './powers.ts';
	import { deedState, divineDiceOpen, nextDeed, segmentSize, segmentTypes } from './rules.ts';
	import Stepper from './Stepper.svelte';

	/** Ce qui sert en jeu, sur un seul écran, téléphone d'abord. Le reste de la fiche attend dans « Fiche complète ». */
	let { editor, table, lists }: { editor: SheetEditor; table: TableRow | null; lists: ScionData['lists'] } = $props();
	const d = $derived(editor.data);

	const STATS = [['initiative', 'Initiative'], ['mouvement', 'Mouvement'], ['defense', 'Défense']] as const;
	const LEVELS = [
		['legendTotal', 'legendSpent', 'Légende', 'var(--acc)'],
		['mythosTotal', 'mythosSpent', 'Conscience', 'var(--rare)'],
		['heritageTotal', 'heritageSpent', 'Héritage', 'var(--cool)']
	] as const;
	const levels = $derived(LEVELS.filter(([total], i) => d[total] && (!i || (i === 1 ? d.conscienceMythos : d.heritierDraconique))));
	const active = $derived(d.conditions.filter((c) => c.check));
	const arms = $derived(d.armes.filter((a) => a.equipe));
	const cascades = $derived(d.cascades.filter((c) => c.nom));
	const powers = $derived(allPowers(d, lists).filter((p) => d.pouvoirsSeance.includes(p.key)));
	const axes = $derived(virtueAxes(d, lists));
	/** Seulement les Actes écrits ; les autres attendent dans la fiche complète. */
	const actes = $derived(deeds(d).map((a) => ({ ...a, text: String(d[a.key] ?? ''), state: deedState(d[`${a.key}Done`]) })).filter((a) => a.text));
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
				<span>{traitName(t)}{#if t.kind === 'comp' && specsOf(d.comp[t.key]).length}<small>{specsOf(d.comp[t.key]).join(', ')}</small>{/if}</span><b>{v}</b>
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
		<Bloc id="seance-pouvoirs" resume={[powers.map((p) => ({ value: p.name }))]} title="Pouvoirs" empty="Aucun pouvoir choisi">
			{#snippet aside()}{#if powers.length}<span class="count">★ {powers.length} choisi{powers.length > 1 ? 's' : ''}</span>{/if}{/snippet}
			{#each powers as p (p.key)}
				<details class="item power">
					<summary><span class="what"><b>{p.name}</b><small>{p.note}</small></span><i aria-hidden="true">⌄</i></summary>
					{#each p.texts as t, i (i)}<p>{t.replace(/\s*•\s*/g, '\n• ').trim()}</p>{:else}<p>Pas de description.</p>{/each}
				</details>
			{:else}
				<p class="hint">Dans la fiche complète, touche l’étoile ☆ d’un Talent, d’un Don ou d’un autre pouvoir : il apparaîtra ici.</p>
			{/each}
		</Bloc>
		<Bloc id="seance-ressources" resume={resources} title="Ressources">
			<dl class="stats">
				{#each STATS as [key, l] (key)}<div><dt>{l}</dt><dd>{d[key] || 0}</dd></div>{/each}
			</dl>
			{#each levels as [total, spent, l, color] (l)}
				<Stepper label={l} note="Disponible sur {d[total]}" value={d[total] - d[spent]} max={d[total]} {color} onpick={(v) => (d[spent] = d[total] - v)} />
			{/each}
			{#if divineDiceOpen(d)}<Stepper label="Dés Divins" value={d.desDivins} max={10} color="var(--good)" onpick={(v) => (d.desDivins = v)} />{/if}
			{#if table}
				<dl class="stats two">
					<div><dt>Momentum</dt><dd style="color: var(--acc)">{table.momentum ?? 0}</dd></div>
					<div><dt>Dés Collatéraux</dt><dd style={table.collateraux ? 'color: var(--bad)' : undefined}>{table.collateraux ?? 0}</dd></div>
				</dl>
			{:else}
				<Stepper label="Momentum" value={d.momentum} max={10} color="var(--acc)" onpick={(v) => (d.momentum = v)} />
				<Stepper label="Dés Collatéraux" value={d.desCollateraux} max={10} color="var(--bad)" onpick={(v) => (d.desCollateraux = v)} />
			{/if}
		</Bloc>
	</div>
	<div class="col">
		<Bloc id="seance-attributs" resume={[known('attr')]} title="Attributs">{@render traits('attr')}</Bloc>
		<Bloc id="seance-competences" resume={[known('comp')]} title="Compétences">{@render traits('comp')}</Bloc>
	</div>
	<div class="col last">
		<div class="pact">
		{#if axes.length}
			<Bloc id="seance-vertus" title="Vertus" resume={[axes.map((a): Fact => ({ value: d[a.key] ? `${a.ends[d[a.key] > 0 ? 1 : 0]} ${Math.abs(d[a.key])}` : a.ends.join(' et ') }))]}>
				{#each axes as a (a.key)}<Axis tall title={a.title} left={a.ends[0]} right={a.ends[1]} value={d[a.key]} onpick={(v) => (d[a.key] = v)} />{/each}
			</Bloc>
		{/if}
		<Bloc id="seance-actes" title="Actes" empty="Aucun Acte écrit" resume={actes.map((a): Fact[] => [{ label: a.label, value: a.text, struck: !!a.state }])}>
			{#if actes.length}
				<ul class="deeds">
					{#each actes as a (a.key)}
						<li>
							<button type="button" class={['tick', { on: a.state, won: a.state === 1 || a.state === 2, lost: a.state === 3 }]} aria-label="{a.label} : {DEED_STATES[a.state]}" onclick={() => (d[`${a.key}Done`] = nextDeed(a.state))}></button>
							<div><small>{a.label}</small><span class={{ struck: a.state }}>{a.text}</span></div>
						</li>
					{/each}
				</ul>
			{:else}<p class="hint">Écris tes Actes dans la fiche complète, onglet Légende : ils se cochent ici.</p>{/if}
		</Bloc>
		</div>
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
		font-size: 1rem;
	}
	p {
		margin: 4px 0 0;
		font-size: 0.875rem;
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
		color: var(--bad);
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
		font-size: 0.8125rem;
		color: var(--sub);
	}
	dd {
		margin: 0;
		font: 400 1.75rem var(--disp);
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
		font-size: 0.9375rem;
		text-align: left;
		color: var(--text);
		cursor: pointer;
	}
	.traits.attr button {
		flex-direction: column;
		justify-content: center;
		gap: 0;
		padding-inline: 2px;
		font-size: 0.875rem;
	}
	.traits small {
		display: block;
		font-size: 0.8125rem;
		color: var(--sub);
	}
	.traits b {
		font: 400 1.375rem var(--disp);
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
	.pact {
		display: contents;
	}
	.deeds {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.deeds li {
		display: flex;
		align-items: center;
		gap: 8px;
		padding-block: 4px;
	}
	.deeds li + li {
		border-top: 1px solid var(--line);
	}
	.deeds .tick {
		margin-left: -8px;
	}
	.deeds div {
		min-width: 0;
		font-size: 0.9375rem;
		line-height: 1.4;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.deeds small {
		display: block;
		font-size: 0.8125rem;
		color: var(--sub);
	}
	.struck {
		text-decoration: line-through;
		color: var(--muted);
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
		font-size: 0.875rem;
		color: var(--acc2);
	}
	.count {
		font-size: 0.8125rem;
		color: var(--sub);
	}
	.power .what {
		flex: 1;
		max-width: none;
		padding-block: 4px;
		font-size: 0.9375rem;
	}
	.power small {
		display: block;
		font-size: 0.8125rem;
		color: var(--sub);
	}
	.power p {
		margin: 0 0 8px;
		white-space: pre-line;
		color: var(--text2);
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
		/* Vertus et Actes juste après les Ressources. */
		.last {
			display: contents;
		}
		.pact {
			display: flex;
			flex-direction: column;
			gap: 14px;
			min-width: 0;
			order: 1;
		}
		.col:nth-child(2) {
			order: 2;
		}
		.last > :global(section) {
			order: 3;
		}
		.traits.comp {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.traits.comp button {
			font-size: 0.875rem;
			padding-inline: 10px;
		}
	}
</style>
