<script lang="ts">
	import type { Snippet } from 'svelte';
	import { TableCounters } from '#lib/table/counters.svelte.ts';
	import type { Campaign } from './campaign.svelte.ts';
	import { titleOf } from './registre.ts';

	/** Réserves de la table, sous la main dans tous les onglets. */
	let { c, children }: { c: Campaign; children?: Snippet } = $props();
	// Un seul par page : la campagne ne change pas sous ses pieds.
	// svelte-ignore state_referenced_locally
	const counters = new TableCounters(() => c.table, (key, value) => (c.table = { ...c.table, [key]: value }));
	const momentum = $derived(counters.shown('momentum'));
	const full = $derived(c.active.length > 0 && momentum >= c.momentumMax);
	const POOLS = [
		{ key: 'momentum', label: 'Momentum', rules: ['Un échec donne +1, et +1 de plus s’il implique une Spécialité. Un échec critique (aucun succès et au moins un 1) donne encore +2.', '1 Momentum ajoute un dé à n’importe quelle réserve, avec l’accord de la table. 3 Momentum ajoutent un intervalle à une action complexe.', 'Au maximum deux par joueur. Réserve pleine : 1 XP de groupe.', 'Invoquer une Vocation : 1 Légende et 2 Momentum pour +1 Échelle.'] },
		{ key: 'tension', label: 'Tension', rules: ['La réserve du MJ. Elle paie la plupart des Éclats : le coût est écrit sur chacun.', 'Les Créatures des PJ utilisent du Momentum à la place.'] },
		{ key: 'collateraux', label: 'Collatéraux', rules: ['+1 dé pour un miracle, un Exploit d’Échelle, un jet avec bonus d’Échelle ou Dés Divins, une Complication non rachetée.', 'À 10 dés, le joueur qui l’a remplie les lance et le MJ choisit les Cascades : Écho 3, Blesser 2, Inciter 2, Immobiliser 2, Raser selon la Taille, Faille 5, Disperser 2.', 'Réserve pleine : tout dé de plus devient une Amélioration.'] }
	] as const;
	let help = $state('');
	const value = (key: (typeof POOLS)[number]['key']) => (key === 'tension' ? c.data.pools.tension : counters.shown(key));
	const bump = (key: (typeof POOLS)[number]['key'], by: number) => (key === 'tension' ? c.spend(by) : counters.bump(key, by));
</script>

<section class="strip surface" aria-label="Réserves et outils">
	<div class="pools">
		{#each POOLS as p (p.key)}
			<div class={['pool', { open: help === p.key }]} role="group" aria-label={p.label}>
				<button type="button" class="name" aria-expanded={help === p.key} title="Rappel des règles" onclick={() => (help = help === p.key ? '' : p.key)}>{p.label}</button>
				{#if !c.archived}<button type="button" class="step" aria-label="{p.label} : un de moins" disabled={value(p.key) <= 0} onclick={() => bump(p.key, -1)}>−</button>{/if}
				<output class={{ full: p.key === 'momentum' && full }}>{value(p.key)}{#if p.key === 'momentum'}<small>/{c.momentumMax}</small>{/if}</output>
				{#if !c.archived}<button type="button" class="step" aria-label="{p.label} : un de plus" onclick={() => bump(p.key, 1)}>+</button>{/if}
			</div>
		{/each}
	</div>
	{#if children}<div class="row">{@render children()}</div>{/if}
	{#each POOLS.filter((p) => p.key === help) as p (p.key)}
		<ul class="rules">{#each p.rules as r (r)}<li>{r}</li>{/each}</ul>
	{/each}
	{#if full}
		<p class="alert" role="status">
			Réserve de Momentum pleine : 1 XP de groupe.
			{#if c.session}{const s = $derived(c.session)}<button type="button" class="go" onclick={() => (s.xp.groupe.pleine = Number(s.xp.groupe.pleine || 0) + 1)}>Noter dans « {titleOf('seances', s)} »</button>{#if Number(s.xp.groupe.pleine)} (noté {s.xp.groupe.pleine} fois){/if}{/if}
		</p>
	{/if}
	{#if counters.error}<p class="alert" role="alert">{counters.error}</p>{/if}
</section>

<style>
	.strip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 20px;
		padding: 12px 20px;
		border-radius: 16px;
	}
	.pools {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 20px;
	}
	.pool {
		display: flex;
		align-items: center;
		gap: 6px;
	}
	.name {
		min-height: 44px;
		padding: 0;
		border: 0;
		background: none;
		font-size: 0.875rem;
		color: var(--sub);
		text-decoration: underline dotted;
		text-underline-offset: 4px;
		cursor: help;
	}
	output {
		min-width: 1.4ch;
		font: 400 1.625rem/1 var(--disp);
		font-variant-numeric: lining-nums;
		text-align: center;
		color: var(--acc2);
	}
	.full {
		color: var(--acc);
	}
	small {
		font: 400 0.875rem/1 var(--body);
		color: var(--muted);
	}
	.step {
		width: 44px;
		height: 44px;
		padding: 0;
		border: 1px solid var(--line);
		border-radius: 50%;
		background: none;
		font-size: 1.125rem;
		cursor: pointer;
	}
	.step:hover:not(:disabled) {
		border-color: var(--acc);
	}
	.step:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.rules,
	.alert {
		flex-basis: 100%;
		margin: 0;
		font-size: 0.875rem;
		line-height: 1.55;
		color: var(--sub);
	}
	.rules {
		padding-left: 18px;
	}
	.alert {
		color: var(--acc2);
	}
	@media (max-width: 760px) {
		.strip {
			padding: 12px 14px;
		}
		/* Les trois tiennent sur une ligne ; toucher un nom montre ses boutons et son rappel. */
		.pools {
			width: 100%;
			justify-content: space-between;
			gap: 8px;
		}
		.pool {
			display: grid;
			grid-template-columns: auto auto auto;
			justify-content: center;
			gap: 0 6px;
		}
		.name {
			grid-column: 1 / -1;
			min-height: 36px;
		}
		output {
			align-self: center;
			grid-column: 2;
		}
		.pool:not(.open) .step {
			display: none;
		}
		.row {
			width: 100%;
		}
		.row > :global(.btn) {
			flex: 1 0 auto;
			padding: 0 8px;
			font-size: 0.875rem;
		}
	}
</style>
