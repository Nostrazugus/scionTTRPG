<script module lang="ts">
	/** Emplacements du dernier combat dont le joueur a déjà vu la proposition, par personnage, sur cet appareil. */
	const KEY = 'scion-combat-propose';
	function read(): Record<string, string[]> {
		try {
			return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
		} catch {
			return {};
		}
	}
</script>

<script lang="ts">
	import { slide } from 'svelte/transition';
	import type { Track } from '#lib/initiative/initiative.ts';

	/** Pendant un combat, la fiche complète propose le Mode séance. Une seule fois par combat. */
	let { track, char, onaccept }: { track: Track; char: string; onaccept: () => void } = $props();
	let seen = $state.raw(read());
	const answered = $derived(track.slots.some((s) => seen[char]?.includes(s.id)));
	function answer() {
		seen = { ...seen, [char]: track.slots.map((s) => s.id) };
		try {
			localStorage.setItem(KEY, JSON.stringify(seen));
		} catch {
			// Navigation privée : la réponse vaut pour cette visite.
		}
	}
</script>

{#if !answered}
	<div class="offer" role="status" transition:slide={{ duration: 250 }}>
		<p><b>Un combat est en cours.</b> Le Mode séance montre ta santé, tes pouvoirs et tes jets sur un seul écran.</p>
		<div>
			<button type="button" class="btn primary" onclick={() => { answer(); onaccept(); }}>Passer en Mode séance</button>
			<button type="button" class="btn" onclick={answer}>Rester ici</button>
		</div>
	</div>
{/if}

<style>
	.offer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 24px;
		padding: 14px 18px;
		border: 1px solid var(--acc);
		border-radius: 14px;
	}
	p {
		flex: 1 1 280px;
		margin: 0;
		font-size: 0.9375rem;
		line-height: 1.5;
		color: var(--text2);
	}
	b {
		font-weight: 600;
		color: var(--text);
	}
	div > div {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
</style>
