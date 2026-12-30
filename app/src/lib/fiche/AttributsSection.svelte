<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import DotLegend from './DotLegend.svelte';
	import Dots from './Dots.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import { specsOf } from './effects.ts';
	import RemoveButton from './RemoveButton.svelte';
	import RollName from './RollName.svelte';
	import { applyChemins, cheminGaps, cheminPoints, cheminSources, nextDot, setApproche } from './rules.ts';
	import { APPROCHES, ATTR_NAMES, COMPETENCES, type Dot } from './sheet.ts';

	import { canRaise, costOf, raise, removeAnswers, xpLeft, type Raised } from './xp.ts';

	interface Props {
		editor: SheetEditor;
		/** Pour le barème d'XP ; sans lui (Mode séance), pas d'achat. */
		lists?: ScionData['lists'];
	}
	let { editor, lists = {} }: Props = $props();
	const d = $derived(editor.data);
	/** Mode achat : le coût s'affiche à côté de chaque trait. */
	let buying = $state(false);
	const COST = $derived({ attr: costOf(lists, 'Attribut'), comp: costOf(lists, 'Compétence') });
	const count = (dots: Dot[]) => dots.filter(Boolean).length;
	/** Une Spécialité s'attend à partir de 3 points ; ailleurs, son champ s'ouvre à la demande. */
	const earned = (c: (typeof d.comp)[string]) => c.v.filter((v, i) => v || c.cheminLocked[i]).length >= 3;
	/** Champs ouverts : un texte effacé pour être réécrit ne referme pas le sien. */
	const writing: Record<string, boolean> = $state({});
	let asked = '';
	const sources = $derived(cheminSources(d));
	const gaps = $derived(cheminGaps(d));
	/** « Chemins : Rôle 3 + Origine 2 » ; sans détail tant que la fiche n'est pas recalculée. */
	const origin = (name: string, red: number) => {
		const from = sources.get(name) ?? [];
		const sum = from.reduce((n, s) => n + s.points, 0);
		if (!red || cheminPoints(from) !== red) return undefined;
		return `Chemins : ${from.filter((s) => s.points).map((s) => `${s.chemin} ${s.points}`).join(' + ')}${sum > 5 ? ', limité à 5' : ''}`;
	};
	const skills = $derived(
		COMPETENCES.flatMap(([key, name]): Fact[] => {
			const c = d.comp[key];
			const fixed = count(c.cheminLocked.map(Number) as Dot[]);
			const own = c.v.filter((v, i) => v && !c.cheminLocked[i]).length;
			if (!fixed && !own) return [];
			return [{ label: specsOf(c).length ? `${name} (${specsOf(c).join(', ')})` : name, value: fixed + own, strong: true, color: own ? 'var(--acc2)' : 'var(--bad)' }];
		})
	);
</script>

{#snippet origins(chemins: boolean)}
	<div class="origins">
		<DotLegend {chemins} />
		{#if COST.attr && COST.comp}
			<div class="spend edit-only">
				{#if buying}<span>{xpLeft(d)} XP disponibles</span>{/if}
				<button type="button" class={['btn', { primary: buying }]} aria-pressed={buying} onclick={() => (buying = !buying)}>{buying ? 'Terminer' : 'Dépenser de l’XP'}</button>
			</div>
		{/if}
	</div>
{/snippet}
{#snippet buy(trait: Raised, name: string)}
	{#if buying}
		{const cost = $derived(COST[trait.kind])}
		{#if canRaise(d, trait)}
			<button type="button" class="buy edit-only" disabled={cost > xpLeft(d)} aria-label="Ajouter un point en {name} pour {cost} XP" onclick={() => (editor.notice = raise(d, trait, cost))}>+1 pour {cost} XP</button>
		{:else}
			<span class="full">Au maximum</span>
		{/if}
	{/if}
{/snippet}

<Bloc id="attributs" title="Attributs"
	help="Chaque Attribut commence avec un point. Ton Approche en ajoute deux à chaque Attribut de sa ligne ; répartis ensuite 6, 4 et 2 points entre les colonnes, selon leur priorité. Chaque clic sur un point change sa couleur. Touche un nom pour le lancer aux dés."
	resume={[
		d.approche ? [{ label: 'Approche', value: APPROCHES.find((a) => a.key === d.approche)?.name ?? d.approche, color: 'var(--acc)' }] : [],
		...APPROCHES.map((a) => a.attrs.map((k): Fact => ({ label: ATTR_NAMES[k], value: count(d.attr[k]), strong: true, color: count(d.attr[k]) ? 'var(--acc2)' : 'var(--muted)' })))
	]}
>
	{@render origins(false)}
	<div class="attrs">
		<div class="cols" aria-hidden="true"><span></span><span>Mental</span><span>Physique</span><span>Social</span></div>
		{#each APPROCHES as a (a.key)}
			<div class={['row', { active: d.approche === a.key }]}>
				<button type="button" class="approche" aria-pressed={d.approche === a.key} aria-label="Approche {a.name}" onclick={() => setApproche(d, a.key)}>{a.name}</button>
				{#each a.attrs as key (key)}
					<div class="attr">
						<div class="title"><RollName trait={{ kind: 'attr', key }} /></div>
						<Dots label={ATTR_NAMES[key]} dots={d.attr[key]} onpick={(i) => (d.attr[key][i] = nextDot(d.attr[key][i]))} />
						{@render buy({ kind: 'attr', key }, ATTR_NAMES[key])}
					</div>
				{/each}
			</div>
		{/each}
	</div>
</Bloc>

{#if gaps.length}
	<section class="card gaps" aria-label="Points des Chemins à recalculer">
		<p><b>Les points de tes Chemins s’additionnent désormais.</b> Voici ce qui changerait :</p>
		<ul>
			{#each gaps as g (g.key)}
				<li>{g.name} : {g.before.red} rouge{g.before.red > 1 ? 's' : ''} ({g.before.total} au total) → <b>{g.after.red} rouge{g.after.red > 1 ? 's' : ''} ({g.after.total} au total)</b>{g.after.aside > g.before.aside ? `, ${g.after.aside - g.before.aside} de tes points mis de côté` : ''}</li>
			{/each}
		</ul>
		<p class="hint">Tes points or, violets et verts se placent après les rouges. Si tu en avais ajouté pour compenser, retire-les ensuite.</p>
		<button type="button" class="btn primary edit-only" onclick={() => applyChemins(d)}>Recalculer</button>
	</section>
{/if}

<Bloc id="competences" title="Compétences" empty="Aucun point"
	help="Les points rouges viennent de tes Chemins : 3, 2 ou 1 selon la priorité, additionnés, 5 au plus. Une Compétence à 3 points ou plus gagne une Spécialité. Touche un nom pour le lancer aux dés."
	resume={[skills]}
>
	{@render origins(true)}
	<div class={['comps', { buying }]}>
		{#each COMPETENCES as [key, name] (key)}
			{const c = $derived(d.comp[key])}
			<div class="comp">
				<button type="button" class={['tick', { on: c.check }]} aria-label="{name}, liée à un Chemin" aria-pressed={c.check} onclick={() => (c.check = !c.check)}></button>
				<span class="name"><RollName trait={{ kind: 'comp', key }} /></span>
				<Dots label={name} dots={c.v} locked={c.cheminLocked} origin={origin(name, c.cheminLocked.filter(Boolean).length)} onpick={(i) => (c.v[i] = nextDot(c.v[i]))} />
				{#if c.spec || writing[key] || earned(c)}
					<input class="plain" type="text" bind:value={c.spec} placeholder="Spécialité" aria-label="Spécialité, {name}" onfocus={() => (writing[key] = true)} {@attach (el) => { if (asked === key) el.focus(); asked = ''; }} />
				{:else}
					<button type="button" class="more edit-only" aria-label="Ajouter une Spécialité en {name}" onclick={() => (writing[(asked = key)] = true)}>+ Spécialité</button>
				{/if}
				{#each c.specs ?? [] as spec, i (i)}
					{const drop = () => c.specs!.splice(i, 1)}
					<div class="extra">
						<input class="plain" type="text" bind:value={c.specs![i]} placeholder="Spécialité" aria-label="Spécialité {i + 2}, {name}" />
						<RemoveButton what={spec || 'cette Spécialité'} onremove={drop} answers={() => removeAnswers(d, (e) => e.kind === 'spec' && e.key === key && e.nom === spec.trim(), drop)} />
					</div>
				{/each}
				{#if c.spec && (c.specs ?? []).every((s) => s.trim())}
					<button type="button" class="more edit-only" aria-label="Ajouter une autre Spécialité en {name}" onclick={() => (c.specs = [...(c.specs ?? []), ''])}>+ Autre Spécialité</button>
				{/if}
				{@render buy({ kind: 'comp', key }, name)}
			</div>
		{/each}
	</div>
</Bloc>

<style>
	.gaps ul {
		margin: 8px 0;
		padding-left: 20px;
	}
	.attrs {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.cols,
	.row {
		display: grid;
		grid-template-columns: 130px repeat(3, minmax(0, 1fr));
		gap: 16px;
		align-items: center;
		padding: 0 12px;
	}
	.cols {
		font-size: 0.875rem;
		color: var(--muted);
	}
	.row {
		padding-block: 10px;
		border-radius: 14px;
		transition: background-color 0.3s;
	}
	.row.active {
		background: color-mix(in srgb, var(--acc) 9%, transparent);
	}
	.approche {
		min-height: 44px;
		padding: 0 14px;
		border-radius: 12px;
		border: 1px solid var(--line2);
		background: none;
		color: var(--text2);
		font-size: 0.9375rem;
		cursor: pointer;
	}
	.approche[aria-pressed='true'] {
		border-color: var(--acc);
		color: var(--acc2);
		font-weight: 600;
	}
	.approche:disabled {
		cursor: default;
	}
	.title {
		font: 400 1.125rem var(--disp);
		color: var(--text);
	}
	.attr :global(.dots) {
		margin-left: -5px;
	}
	.comps {
		columns: 2;
		column-gap: 40px;
	}
	.comp {
		break-inside: avoid;
		display: grid;
		grid-template-columns: 44px minmax(0, 1fr) auto;
		align-items: center;
		padding-bottom: 14px;
	}
	.name {
		font-size: 1rem;
		color: var(--text);
	}
	.comp .plain {
		grid-column: 2 / -1;
	}
	.extra {
		grid-column: 2 / -1;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		margin-top: 6px;
	}
	.extra .plain {
		grid-column: auto;
	}
	.more {
		grid-column: 2;
		justify-self: start;
		min-height: 36px;
		padding: 0;
		border: 0;
		background: none;
		font-size: 0.875rem;
		color: var(--sub);
		cursor: pointer;
	}
	.more:hover {
		color: var(--acc2);
	}
	.buying .plain {
		grid-column: 2;
	}
	.origins {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px 20px;
	}
	.spend {
		display: flex;
		align-items: center;
		gap: 14px;
		font-size: 0.9375rem;
		color: var(--acc2);
	}
	.buy {
		min-height: 36px;
		margin: 4px 0 4px 8px;
		padding: 0 12px;
		border-radius: 999px;
		border: 1px solid #55ad74;
		background: none;
		color: var(--good);
		font-size: 0.875rem;
		font-variant-numeric: tabular-nums;
		cursor: pointer;
	}
	.attr .buy {
		margin-left: 0;
	}
	.buy:disabled {
		border-color: var(--line2);
		color: var(--sub);
		cursor: default;
	}
	.full {
		align-self: center;
		margin-left: 8px;
		font-size: 0.875rem;
		color: var(--sub);
	}
	.attr .full {
		display: block;
		margin: 4px 0;
		line-height: 2.25rem;
	}
	@media (max-width: 1000px) {
		.comps {
			columns: 1;
		}
	}
	@media (max-width: 640px) {
		.name {
			font-size: 0.9375rem;
		}
		.comp :global(.dot) {
			width: 30px;
		}
	}
	@media (max-width: 760px) {
		.cols {
			display: none;
		}
		.row {
			grid-template-columns: 1fr;
			gap: 4px;
			border: 1px solid var(--line);
		}
		.approche {
			justify-self: start;
			margin-bottom: 6px;
		}
		/* Le nom garde toute sa largeur ; ce sont les points qui se resserrent. */
		.attr {
			display: grid;
			grid-template-columns: minmax(max-content, 1fr) minmax(130px, 190px);
			align-items: center;
			gap: 0 8px;
		}
		.attr .buy,
		.attr .full {
			grid-column: 2;
			justify-self: end;
		}
		.buy {
			min-height: 44px;
		}
	}
</style>
