<script lang="ts">
	import { tray } from '#lib/fiche/dice.svelte.ts';
	import FloatPanel from '#lib/ui/FloatPanel.svelte';
	import type { Track } from './initiative.ts';
	import InitiativeList from './InitiativeList.svelte';

	/** La piste vue par un joueur, dans sa fenêtre : rien n'y est modifiable. */
	interface Props {
		track: Track;
		mine: string[];
		onclose: () => void;
		top?: number;
		bottom?: number;
		right?: number;
	}
	let { track, mine, onclose, ...edges }: Props = $props();
</script>

<FloatPanel title="Initiative" what="l’initiative" place={tray.prefs.placeInitiative} onplace={(at) => tray.setPref('placeInitiative', at)} {onclose} {...edges}>
	<p>Round {track.round}</p>
	<InitiativeList {track} {mine} />
</FloatPanel>

<style>
	p {
		margin: 0;
		font: 400 1.25rem var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--acc2);
	}
</style>
