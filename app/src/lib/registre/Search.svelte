<script lang="ts">
	import { KINDS, type Campaign } from './campaign.svelte.ts';
	import { search } from './registre.ts';

	/** Recherche dans tout le registre. */
	let { c }: { c: Campaign } = $props();
	let query = $state('');
	const found = $derived(search(c.items, query));
	let box: HTMLElement | undefined = $state();
	let open = $state(false);
	function pick(i: (typeof found)[number]) {
		open = false;
		query = '';
		c.go(i.kind, i.id);
	}
</script>

<svelte:window onpointerdown={(e) => open && !box?.contains(e.target as Node) && (open = false)} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="search" bind:this={box} onkeydown={(e) => e.key === 'Escape' && (open = false)}>
	<form onsubmit={(e) => { e.preventDefault(); if (found[0]) pick(found[0]); }}>
		<input class="plain" type="search" bind:value={query} oninput={() => (open = true)} onfocus={() => (open = true)} placeholder="Chercher dans le registre…" aria-label="Chercher dans le registre" autocomplete="off" />
	</form>
	{#if open && query.trim()}
		<ul>
			{#each found as i (i.id)}
				<li><button type="button" onclick={() => pick(i)}><span>{i.title}</span><span class="sub">{[KINDS[i.kind].one, i.sub].filter(Boolean).join(' · ')}</span></button></li>
			{:else}<li class="sub none">Rien ne contient tous ces mots.</li>{/each}
		</ul>
	{/if}
</div>

<style>
	.search {
		position: relative;
		flex: 1 1 220px;
		max-width: 320px;
	}
	ul {
		position: absolute;
		z-index: 24;
		top: calc(100% + 6px);
		right: 0;
		width: max(100%, 300px);
		max-width: calc(100vw - 32px);
		max-height: 60vh;
		overflow-y: auto;
		list-style: none;
		margin: 0;
		padding: 6px;
		background: var(--panel);
		border: 1px solid var(--line2);
		border-radius: 14px;
		box-shadow: 0 18px 60px rgb(0 0 0 / 0.5);
	}
	button {
		width: 100%;
		min-height: 44px;
		padding: 8px 12px;
		border: 0;
		border-radius: 10px;
		background: none;
		display: flex;
		flex-direction: column;
		text-align: left;
		cursor: pointer;
	}
	button:hover {
		background: var(--chip);
	}
	.none {
		padding: 12px;
	}
	@media (max-width: 760px) {
		.search {
			max-width: none;
			flex-basis: 140px;
		}
		ul {
			right: auto;
			left: 0;
			width: calc(100vw - 32px);
		}
	}
</style>
