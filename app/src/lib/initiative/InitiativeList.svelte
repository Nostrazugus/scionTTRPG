<script lang="ts">
	import type { Snippet } from 'svelte';
	import { flip } from 'svelte/animate';
	import StateWord from './StateWord.svelte';
	import { position, taker, type Slot, type Track } from './initiative.ts';

	/** La piste, du premier au dernier. `mine` : personnages de celui qui regarde ; `detail` : réglages du MJ sous l'emplacement ouvert. */
	interface Props {
		track: Track;
		mine?: string[];
		open?: string;
		onopen?: (slot: string) => void;
		detail?: Snippet<[Slot]>;
	}
	let { track, mine = [], open = '', onopen, detail }: Props = $props();
	const at = $derived(position(track));
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
</script>

{#snippet line(s: Slot, i: number)}
	{const who = $derived(taker(track, s))}
	<span class="score">{s.score}</span>
	<span class="who">
		<span class="name">{who.name}{#if who.state}{' · '}<StateWord state={who.state} />{/if}</span>
		<small>{s.side === 'pj' ? 'Joueurs' : who.name === 'PNJ' ? 'Nom caché' : 'PNJ'}{detail && s.side === 'pnj' && !who.shown ? ' · nom caché aux joueurs' : ''}</small>
	</span>
	<span class="state">{i === at ? (mine.includes(s.by) ? 'À toi' : 'En cours') : i < at ? 'A agi' : ''}</span>
{/snippet}

<ol>
	{#each track.slots as s, i (s.id)}
		<li class={[s.side, { now: i === at, done: i < at }]} aria-current={i === at ? 'step' : undefined} animate:flip={{ duration: still ? 0 : 300 }}>
			{#if onopen}
				<button type="button" class="row" aria-expanded={open === s.id} onclick={() => onopen(open === s.id ? '' : s.id)}>{@render line(s, i)}</button>
				{#if open === s.id}{@render detail?.(s)}{/if}
			{:else}
				<div class="row">{@render line(s, i)}</div>
			{/if}
		</li>
	{/each}
</ol>

<style>
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	li {
		--c: var(--acc);
		border: 1px solid var(--line);
		border-radius: 14px;
		background: var(--panel);
		transition:
			opacity 0.3s,
			border-color 0.3s;
	}
	.pnj {
		--c: var(--bad);
	}
	.now {
		border-color: var(--c);
		background: color-mix(in srgb, var(--c) 12%, var(--panel));
	}
	.done .row {
		opacity: 0.55;
	}
	.row {
		width: 100%;
		min-height: 58px;
		padding: 6px 14px;
		display: grid;
		grid-template-columns: 34px minmax(0, 1fr) auto;
		align-items: center;
		gap: 12px;
		border: 0;
		background: none;
		text-align: left;
	}
	button.row {
		cursor: pointer;
	}
	.score {
		font: 400 1.75rem/1 var(--disp);
		font-variant-numeric: lining-nums;
		text-align: center;
		color: var(--c);
	}
	.name {
		display: block;
		font-size: 1rem;
		overflow-wrap: anywhere;
		color: var(--text);
	}
	small {
		font-size: 0.8125rem;
		color: var(--sub);
	}
	.state {
		font-size: 0.875rem;
		color: var(--sub);
	}
	.now .state {
		font-weight: 500;
		color: var(--c);
	}
</style>
