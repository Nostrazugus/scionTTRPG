<script lang="ts">
	import DiceFaces from './DiceFaces.svelte';
	import { outcome, plural, signed, SPECIALS, thresholds, VERDICTS } from './dice.ts';
	import type { RollFeed } from './rolls.svelte.ts';

	/** Jets de la séance, le plus récent en haut ; chacun se déplie pour montrer ses dés. */
	let { feed }: { feed: RollFeed } = $props();
	const hour = (at: string) => new Date(at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
</script>

{#each feed.list as r (r.id)}
	{const o = $derived(outcome(r.dice, r.setup))}
	<details class="roll">
		<summary>
			<span class="who">{r.character}{#if r.title}<em>{r.title}</em>{/if}<small>{r.label}{r.setup.momentum ? ` + ${r.setup.momentum} Momentum` : ''} = {r.setup.pool} · {hour(r.at)}{r.audience === 'mj' ? ' · pour le MJ' : ''}</small></span>
			<b class={o.state}>{signed(o.total)}<small>{o.special ? SPECIALS[o.special][0] : VERDICTS[o.state]}</small></b>
		</summary>
		<DiceFaces dice={r.dice} threshold={r.setup.threshold} small />
		<p class="why">Difficulté {r.setup.difficulty}{r.setup.enhancements ? `, ${plural(r.setup.enhancements, 'Amélioration')}` : ''}{r.setup.complications ? `, ${plural(r.setup.complications, 'Complication')}` : ''}, {thresholds(r.setup.threshold, r.setup.again)}</p>
	</details>
{:else}
	<p class="why">{feed.unread ? 'Les jets de la table ne peuvent pas être lus pour l’instant.' : 'Aucun jet pour l’instant.'}</p>
{/each}

<style>
	p {
		margin: 0;
	}
	small {
		font-size: 13px;
		font-weight: 400;
	}
	summary {
		min-height: 44px;
		cursor: pointer;
	}
	.why {
		margin-top: 4px;
		font-size: 14px;
		line-height: 1.45;
		color: var(--sub);
	}
	.success {
		--c: #6fc48d;
	}
	.failure,
	.critical {
		--c: #e07a77;
	}
	.roll > summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding-block: 8px;
		list-style: none;
	}
	.roll > summary::-webkit-details-marker {
		display: none;
	}
	.roll + .roll {
		border-top: 1px solid var(--line);
	}
	.roll[open] {
		padding-bottom: 12px;
	}
	.who {
		min-width: 0;
		font-size: 15px;
		color: var(--text2);
	}
	.who em {
		display: block;
		margin-top: 2px;
		font: 400 17px var(--disp);
		color: var(--acc2);
		overflow-wrap: anywhere;
	}
	.who small {
		display: block;
		margin-top: 2px;
		color: var(--sub);
	}
	.roll b {
		display: grid;
		justify-items: end;
		flex-shrink: 0;
		font: 400 24px/1.1 var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--c);
	}
	.roll b small {
		font-family: var(--body);
	}
</style>
