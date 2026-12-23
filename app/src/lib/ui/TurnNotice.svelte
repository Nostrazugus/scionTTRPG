<script module lang="ts">
	/** Dernier tour annoncé : changer de page ne le répète pas. */
	let told = '';
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { taker } from '#lib/initiative/initiative.ts';
	import { LiveTrack } from '#lib/initiative/live.svelte.ts';
	import { toasts } from './toasts.svelte.ts';

	/** « C'est à toi » : un message là où la piste ne se voit pas, et une vibration partout (Android). */
	let { table, mine, spoken, sheet }: { table: string; mine: string[]; spoken: boolean; sheet: (char: string) => string } = $props();
	const live = $derived(new LiveTrack(table, false));
	$effect(() => live.start());

	const now = $derived(live.track?.slots.find((s) => s.id === live.track!.current));
	const char = $derived(now && live.track && mine.includes(taker(live.track, now)?.id) ? taker(live.track, now).id : '');
	const turn = $derived(char ? `${live.track!.round}:${now!.id}` : '');
	const href = $derived(char && sheet(char));
	$effect(() => {
		if (!turn || told === turn) return;
		told = turn;
		navigator.vibrate?.([200, 100, 200]);
	});
	$effect(() => {
		if (!turn || !spoken) return;
		const id = untrack(() => toasts.pin({ text: 'C’est à toi !', label: 'Ouvrir ma fiche', href }));
		// Le message part avec le tour.
		return () => toasts.drop(id);
	});
</script>
