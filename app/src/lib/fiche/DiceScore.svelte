<script lang="ts">
	import { fade } from 'svelte/transition';
	import type { Roll } from '#lib/supabase/rolls.ts';
	import DiceFaces from './DiceFaces.svelte';
	import { outcome, plural, signed, VERDICTS } from './dice.ts';

	/** Résultat d'un jet : nombre de succès, verdict et chaque dé. */
	let { roll, rolling }: { roll: Roll; rolling: boolean } = $props();
	const result = $derived(outcome(roll.dice, roll.setup));
</script>

<div class={['score', rolling ? 'wait' : result.state]}>
	{#if rolling}
		<p class="verdict">Les dés roulent…</p>
	{:else}
		<strong>{signed(result.total)}</strong>
		<div in:fade={{ duration: 200 }}>
			<p class="verdict">{VERDICTS[result.state]}</p>
			<p class="why">
				{#if result.hits}{result.hits} succès aux dés{roll.setup.enhancements ? ` + ${plural(roll.setup.enhancements, 'Amélioration')}` : ''}, Difficulté {roll.setup.difficulty}
				{:else if result.ones}Aucun succès : chaque « 1 » compte pour −1
				{:else}Aucun succès, et aucun « 1 »{/if}
			</p>
		</div>
	{/if}
</div>
<DiceFaces dice={roll.dice} threshold={roll.setup.threshold} {rolling} />

<style>
	p {
		margin: 0;
	}
	.score {
		display: flex;
		align-items: center;
		gap: 18px;
		min-height: 84px;
	}
	.score strong {
		font: 400 4.5rem/1 var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--c);
	}
	.success {
		--c: var(--good);
	}
	.failure,
	.critical {
		--c: var(--bad);
	}
	.verdict {
		font: 400 1.5rem var(--disp);
		color: var(--c, var(--sub));
	}
	.why {
		margin-top: 4px;
		font-size: 0.875rem;
		line-height: 1.45;
		color: var(--sub);
	}
</style>
