<script lang="ts">
	import type { Entry } from './catalog.ts';
	import type { Query, SearchOptions } from './search.ts';
	import { account } from './account.svelte.ts';
	import Highlight from './Highlight.svelte';

	interface Props {
		label: string;
		/** Déjà rangées par catégorie. */
		entries: Entry[];
		current?: Entry;
		owned: Set<string>;
		query: Query;
		options: SearchOptions;
		href: (e: Entry) => string;
		onchoose: (event: MouseEvent, e: Entry) => void;
	}
	let { label, entries, current, owned, query, options, href, onchoose }: Props = $props();
	const uid = $props.id();

	const keyOf = (e: Entry) => `${e.tab}/${e.group}`;
	const groups = $derived.by(() => {
		const out: { key: string; name: string; entries: Entry[] }[] = [];
		for (const e of entries) {
			if (out.at(-1)?.name !== e.group || !out.length) out.push({ key: keyOf(e), name: e.group, entries: [] });
			out.at(-1)!.entries.push(e);
		}
		return out;
	});
	/** Catégories repliées à la main, « onglet/catégorie ». */
	let shut: Record<string, boolean> = $state({});

	let scroller: HTMLElement | undefined = $state();
	// L'entrée ouverte est toujours visible dans la liste, sans faire bouger la page.
	$effect(() => {
		if (current) shut[keyOf(current)] = false;
	});
	$effect(() => {
		void entries;
		if (!current || !scroller) return;
		const link = scroller.querySelector<HTMLElement>('[aria-current]');
		if (!link) return;
		const box = scroller.getBoundingClientRect();
		const at = link.getBoundingClientRect();
		// 48 px : le titre de catégorie collé en haut.
		if (at.top < box.top + 48 || at.bottom > box.bottom) scroller.scrollTop += at.top - box.top - box.height / 3;
	});
</script>

<div class="scroller surface" bind:this={scroller} role="group" aria-label={label}>
	{#each groups as g, i (g.key)}
		<section>
			{#if g.name}
				<h3>
					<button type="button" aria-expanded={!shut[g.key]} aria-controls="{uid}-{i}" onclick={() => (shut[g.key] = !shut[g.key])}>
						<span>{g.name}</span><small><i aria-hidden="true">▸</i>{g.entries.length}</small>
					</button>
				</h3>
			{/if}
			<ul id="{uid}-{i}" hidden={!!g.name && shut[g.key]}>
				{#each g.entries as e (e.id)}
					<li>
						<a href={href(e)} onclick={(event) => onchoose(event, e)} class={{ on: e === current, dim: account.has('codex_hidden', e.id) }} aria-current={e === current ? 'true' : undefined}>
							<span class="name"><Highlight text={e.name} {query} {options} /></span>
							{#if owned.has(e.id)}<span class="mark" title="Sur {account.whose ? `la fiche ${account.whose}` : 'ma fiche'}">✓</span>{/if}
							{#if account.has('codex_favorites', e.id)}<span class="mark" title="Favori">★</span>{/if}
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{:else}
		<p>Aucune entrée ne correspond.</p>
	{/each}
</div>

<style>
	.scroller {
		overflow-y: auto;
		scrollbar-width: thin;
		scrollbar-color: var(--acc) transparent;
	}
	h3 {
		position: sticky;
		z-index: 1;
		top: 0;
		margin: 0;
	}
	h3 button {
		width: 100%;
		min-height: 44px;
		padding: 8px 16px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		border: 0;
		border-bottom: 1px solid var(--line);
		background: var(--chip);
		color: var(--acc2);
		font: 600 0.9375rem/1.3 var(--body);
		text-align: left;
		cursor: pointer;
	}
	small {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 8px;
		color: var(--sub);
		font-size: 0.8125rem;
		font-weight: 400;
	}
	i {
		font-style: normal;
		color: var(--acc);
		transition: transform 0.2s;
	}
	[aria-expanded='true'] i {
		transform: rotate(90deg);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li + li {
		border-top: 1px solid var(--line);
	}
	section + section {
		border-top: 1px solid var(--line);
	}
	a {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		padding: 8px 16px;
		color: var(--text);
		text-decoration: none;
		transition: background-color 0.2s;
	}
	a:hover {
		background: var(--chip);
	}
	a.on {
		background: color-mix(in srgb, var(--acc) 16%, transparent);
		box-shadow: inset 3px 0 var(--acc);
	}
	a.dim {
		opacity: 0.5;
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.mark {
		color: var(--acc);
		font-size: 0.8125rem;
	}
	p {
		margin: 0;
		padding: 20px 16px;
		color: var(--sub);
	}
	@media (min-width: 861px) {
		.scroller {
			max-height: max(320px, min(100vh - var(--bar-h) - 40px, var(--room, 100vh) - 16px));
		}
	}
	/* Téléphone : la page entière défile, sans barre dans la barre. */
	@media (max-width: 860px) {
		.scroller {
			overflow: visible;
		}
		section:first-child button {
			border-radius: 18px 18px 0 0;
		}
		.name {
			white-space: normal;
		}
	}
</style>
