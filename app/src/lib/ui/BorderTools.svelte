<script lang="ts">
	import type { Snippet } from 'svelte';
	import { FOLLOWS, type BorderEditor } from './border.svelte.ts';
	import { TRAITS, type Kind, type Pt } from './border.ts';

	/** Les gestes pour tracer et retoucher une frontière, sous sa carte. */
	interface Props {
		e: BorderEditor;
		/** Où poser une zone ronde. */
		center: () => Pt;
		ondone?: () => void;
		/** Sous les boutons : frontières communes, par exemple. */
		children?: Snippet;
	}
	let { e, center, ondone, children }: Props = $props();
	const side = $derived(e.b && e.side >= 0 ? e.b.sides[e.side] : undefined);
	const choices = $derived<Kind[]>(['', ...e.kinds]);
	const near = $derived(!!e.found && Object.values(e.found).some(Boolean));
	const hint = $derived(
		e.busy ? 'Un instant, les lignes de la carte se chargent…'
		: e.said ? e.said
		: e.open ? (e.hand ? 'Fais le tour de la zone d’un seul geste, au doigt, au stylet ou à la souris.' : e.open.length < 3 ? 'Touche la carte pour poser chaque point.' : 'Continue, ou touche le premier point pour refermer.')
		: !e.b ? 'Pose des points, dessine d’un geste, ou pars d’une zone ronde.'
		: e.b.round ? `Glisse le centre pour déplacer la zone, le point du bord pour l’agrandir.${e.simple || e.plan ? '' : ' Pour l’ajuster à une côte, passe d’abord point par point.'}`
		: side ? (e.plan ? 'Sur ton image, un côté reste droit : ajoute des points pour suivre une ligne.' : !e.found ? 'Je cherche les lignes proches…' : near ? 'Les choix grisés n’ont pas de ligne assez près des deux bouts de ce côté.' : 'Aucune ligne assez près des deux bouts. Rapproche-les, ou dézoome.')
		: e.point >= 0 ? 'Glisse ce point pour le déplacer.'
		: `Glisse un point pour le déplacer, un petit rond pour en ajouter un.${e.simple ? ' Une forme approximative suffit.' : e.plan ? '' : ' Touche un côté pour l’ajuster à une côte, une rivière ou une limite.'}`
	);
	function onkeydown(x: KeyboardEvent) {
		if ((x.target as Element).closest?.('input, textarea, select')) return;
		const key = x.key.toLowerCase();
		if ((x.ctrlKey || x.metaKey) && (key === 'z' || key === 'y')) {
			if (key === 'y' || x.shiftKey) e.redo();
			else e.undo();
		} else if ((key === 'delete' || key === 'backspace') && e.point >= 0) void e.drop();
		else if (key === 'escape' && (e.open || e.side >= 0 || e.point >= 0)) {
			if (e.open) e.cancel();
			else e.letGo();
		} else return;
		x.preventDefault();
		x.stopPropagation();
	}
</script>

<svelte:window onkeydowncapture={onkeydown} />

<div class="tools" role="group" aria-label="Frontière">
	<p class="sub" role="status">{hint}</p>
	{#if e.open}
		<div class="row">
			{#if !e.hand}<button type="button" class="btn" disabled={e.open.length < 3} onclick={() => e.close()}>Refermer</button>{/if}
			{#if e.open.length}<button type="button" class="btn quiet" onclick={() => e.undo()}>Retirer le dernier point</button>{/if}
			<button type="button" class="btn quiet" onclick={() => e.cancel()}>Abandonner ce tracé</button>
		</div>
	{:else}
		{#if side && !e.plan}
			<div class="row" role="group" aria-label="Ce que suit ce côté">
				{#each choices as k (k)}
					<button type="button" class={['btn', side.k === k ? 'on' : 'quiet']} aria-pressed={side.k === k} disabled={e.busy || (!!k && side.k !== k && !e.found?.[k])} onclick={() => side.k !== k && e.snap(k)}>{k ? FOLLOWS[k].label : 'Ligne droite'}</button>
				{/each}
			</div>
		{/if}
		{#if !e.b}
			<div class="row">
				<button type="button" class="btn" onclick={() => e.begin()}>Point par point</button>
				<button type="button" class="btn" onclick={() => e.begin(true)}>À main levée</button>
				<button type="button" class="btn" onclick={() => e.circle(center())}>Zone ronde</button>
			</div>
		{:else}
			<div class="row">
				{#if e.b.round}<button type="button" class="btn" onclick={() => e.toPoints()}>Retoucher point par point</button>
				{:else if !e.simple && !e.plan}<button type="button" class="btn" disabled={e.busy} onclick={() => e.all()}>Tout ajuster</button>{/if}
				{#if e.point >= 0}<button type="button" class="btn" disabled={e.busy || e.b.pts.length < 4} onclick={() => e.drop()}>Supprimer ce point</button>{/if}
				<label class="trait">Trait <select class="btn quiet" value={e.b.trait} onchange={(x) => e.trait(TRAITS.find((t) => t.id === x.currentTarget.value)!.id)}>{#each TRAITS as t (t.id)}<option value={t.id}>{t.label}</option>{/each}</select></label>
			</div>
		{/if}
		{@render children?.()}
	{/if}
	<div class="row">
		{#if !e.open}
			<button type="button" class="btn quiet" disabled={e.busy || !e.canUndo} onclick={() => e.undo()}>Annuler</button>
			<button type="button" class="btn quiet" disabled={e.busy || !e.canRedo} onclick={() => e.redo()}>Rétablir</button>
			{#if e.b}<button type="button" class="btn quiet" disabled={e.busy} onclick={() => e.clear()}>Tout effacer</button>{/if}
		{/if}
		{#if ondone}<button type="button" class="btn" disabled={e.busy} onclick={ondone}>Terminé</button>{/if}
	</div>
</div>

<style>
	.tools {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 14px;
		border: 1px solid var(--line2);
		border-radius: 14px;
	}
	.trait {
		display: flex;
		align-items: center;
		gap: 8px;
	}
</style>
