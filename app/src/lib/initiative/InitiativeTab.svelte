<script lang="ts">
	import { taker, type Track } from './initiative.ts';

	/** Bouton de la piste pour un joueur, pendant un combat. Il s'allume quand vient le tour des joueurs. */
	let { track, mine, open, onclick }: { track: Track; mine: string[]; open: boolean; onclick: () => void } = $props();
	const now = $derived(track.slots.find((s) => s.id === track.current));
	const yours = $derived(!!now && mine.includes(taker(track, now).id));
	const ours = $derived(now?.side === 'pj');
</script>

<button type="button" class={['btn', { ours, yours }]} aria-expanded={open} {onclick}>Initiative<span aria-live="polite">{yours ? ' · À toi' : ours ? ' · Aux joueurs' : ''}</span></button>

<style>
	span {
		white-space: pre;
	}
	.ours {
		border-color: var(--acc);
		color: var(--acc2);
	}
	.yours {
		box-shadow: inset 0 0 0 1px var(--acc), 0 0 20px color-mix(in srgb, var(--acc) 45%, transparent);
		font-weight: 600;
	}
</style>
