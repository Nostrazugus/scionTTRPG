<script lang="ts">
	import { flushSync, tick } from 'svelte';
	import EyeOff from '#lib/ui/EyeOff.svelte';
	import { KINDS, type Campaign } from './campaign.svelte.ts';
	import { search } from './registre.ts';

	/** Recherche dans tout le registre. */
	let { c }: { c: Campaign } = $props();
	const uid = $props.id();
	let query = $state('');
	const found = $derived(search(c.items, query));
	let box: HTMLElement | undefined = $state();
	let field: HTMLInputElement | undefined = $state();
	let open = $state(false);
	/** Résultat suivi par les flèches ; Entrée l'ouvre. */
	let at = $state(0);
	/** Sur téléphone, une loupe tient lieu de champ jusqu'à ce qu'on la touche. */
	let wide = $state(false);
	const shown = $derived(open && !!query.trim());

	function expand() {
		flushSync(() => (wide = true));
		field?.focus();
	}
	function close() {
		open = wide = false;
	}
	function pick(i: (typeof found)[number]) {
		close();
		query = '';
		c.go(i.kind, i.id);
	}
	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') return close();
		const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
		if (!by || !shown || !found.length) return;
		e.preventDefault();
		at = (at + by + found.length) % found.length;
		void tick().then(() => box?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
	}
</script>

<svelte:window onpointerdown={(e) => (open || wide) && !box?.contains(e.target as Node) && close()} />

<div class={['search', { wide }]} bind:this={box}>
	<button type="button" class="round loupe" aria-label="Chercher dans le registre" onclick={expand}>
		<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M15.500 15.500L20 20" /></svg>
	</button>
	<form onsubmit={(e) => { e.preventDefault(); if (found[at]) pick(found[at]); }}>
		<input
			class="plain" type="search" bind:value={query} bind:this={field} {onkeydown} oninput={() => { open = true; at = 0; }} onfocus={() => (open = true)}
			role="combobox" aria-expanded={shown} aria-controls="{uid}-list" aria-autocomplete="list" aria-activedescendant={shown && found.length ? `${uid}-${at}` : undefined}
			placeholder="Chercher dans le registre…" aria-label="Chercher dans le registre" autocomplete="off"
		/>
		<button type="button" class="round shut" aria-label="Fermer la recherche" onclick={close}>✕</button>
	</form>
	{#if shown}
		<ul id="{uid}-list" role="listbox" aria-label="Résultats">
			{#each found as i, n (i.id)}
				<!-- Au clavier, le curseur reste dans le champ : les flèches et Entrée suffisent. -->
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li id="{uid}-{n}" role="option" aria-selected={n === at} tabindex="-1" onpointermove={() => (at = n)} onclick={() => pick(i)}><span>{i.title}</span><span class="sub">{[KINDS[i.kind].one, i.sub, i.only && `révélé à ${i.only}`].filter(Boolean).join(' · ')}</span>{#if i.veiled}<span class="eye" role="img" aria-label="Pas encore révélé dans le Journal" title="Pas encore révélé dans le Journal"><EyeOff /></span>{/if}</li>
			{/each}
		</ul>
		{#if !found.length}<p class="none sub" role="status">Rien ne contient tous ces mots.</p>{/if}
	{/if}
</div>

<style>
	.search {
		position: relative;
		flex: 1 1 220px;
		max-width: 320px;
	}
	.round {
		display: none;
		place-items: center;
		flex-shrink: 0;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 1px solid var(--line);
		border-radius: 50%;
		background: none;
		color: var(--text2);
		cursor: pointer;
	}
	ul,
	.none {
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
	ul:empty {
		display: none;
	}
	li {
		min-height: 44px;
		padding: 8px 12px;
		border-radius: 10px;
		display: flex;
		flex-direction: column;
		justify-content: center;
		overflow-wrap: anywhere;
		cursor: pointer;
	}
	li:has(.eye) {
		position: relative;
		padding-right: 42px;
	}
	.eye {
		position: absolute;
		top: 0;
		right: 12px;
		bottom: 0;
		display: grid;
		place-items: center;
		color: var(--sub);
	}
	li[aria-selected='true'] {
		background: var(--chip);
	}
	.none {
		padding: 16px;
	}
	@media (max-width: 760px) {
		.search {
			flex: none;
			max-width: none;
		}
		.loupe,
		.shut {
			display: grid;
		}
		form {
			display: none;
			gap: 8px;
		}
		/* Le champ prend toute la première ligne. */
		.wide {
			position: absolute;
			z-index: 24;
			inset: 0;
			background: var(--bg);
		}
		.wide form {
			display: flex;
		}
		.wide .loupe {
			display: none;
		}
		ul,
		.none {
			width: 100%;
		}
	}
</style>
