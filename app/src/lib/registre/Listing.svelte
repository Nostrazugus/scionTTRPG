<script lang="ts" module>
	import type { Item } from './campaign.svelte.ts';
	/** Façon de ranger la liste : par groupes, ou en n'en gardant qu'une partie. */
	export interface Mode {
		label: string;
		group?: (i: Item) => string;
		keep?: (i: Item) => boolean;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import Picture from '#lib/ui/Picture.svelte';

	/** Liste de gauche d'un onglet. */
	interface Props {
		title: string;
		items: Item[];
		modes: Mode[];
		selected?: string;
		/** Le bouton en haut à droite. */
		action: string;
		onaction: () => void;
		onopen: (id: string) => void;
		empty: string;
		/** Image de chaque élément, s'il en a une. */
		picture?: (id: string) => string | undefined;
		/** Avant la liste. */
		first?: Snippet;
	}
	let { title, items, modes, selected, action, onaction, onopen, empty, picture, first }: Props = $props();
	let mode = $state(0);
	const groups = $derived.by(() => {
		const { keep, group } = modes[mode];
		const shown = keep ? items.filter(keep) : items;
		if (!group) return [{ name: '', items: shown }];
		const names = [...new Set(shown.map(group))].sort((a, b) => a.localeCompare(b, 'fr'));
		return names.map((name) => ({ name, items: shown.filter((i) => group(i) === name) }));
	});
	const pictured = $derived(!!picture && items.some((i) => picture(i.id)));
	const count = $derived(groups.reduce((n, g) => n + g.items.length, 0));
</script>

<nav class="card list" aria-label={title}>
	<div class="head"><h2>{title}</h2><button type="button" class="btn primary" onclick={onaction}>{action}</button></div>
	{@render first?.()}
	<div class="row" role="group" aria-label="Ranger la liste">
		{#each modes as m, i (m.label)}<button type="button" class={['btn', i === mode ? 'on' : 'quiet']} aria-pressed={i === mode} onclick={() => (mode = i)}>{m.label}</button>{/each}
	</div>
	{#each groups as g (g.name)}
		{#if g.name}<h3>{g.name}</h3>{/if}
		<ul>
			{#each g.items as i (i.id)}
				<li>
					<button type="button" class={['item', { on: i.id === selected }]} aria-current={i.id === selected || undefined} onclick={() => onopen(i.id)}>
						{#if pictured}<Picture path={picture!(i.id)} name={i.title} />{/if}
						<span class="text">
							<span>{i.title}</span>
							<span class="sub">{i.sub}{#if i.hidden}{i.sub && ' · '}<span class="secret">inconnu des PJ</span>{/if}</span>
						</span>
					</button>
				</li>
			{/each}
		</ul>
	{/each}
	{#if !count}<p class="sub">{items.length ? 'Rien dans ce tri.' : empty}</p>{/if}
</nav>

<style>
	.list {
		padding: 20px;
	}
	.row {
		gap: 6px;
	}
	.row .btn {
		padding: 0 12px;
		font-size: 0.875rem;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.item {
		width: 100%;
		min-height: 44px;
		padding: 10px 12px;
		border: 1px solid transparent;
		border-radius: 14px;
		background: none;
		display: flex;
		align-items: center;
		gap: 12px;
		text-align: left;
		cursor: pointer;
		overflow-wrap: anywhere;
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.item:hover {
		background: var(--chip);
	}
	.item.on {
		border-color: var(--acc);
		background: var(--chip);
	}
	.item .sub {
		font-size: 0.8125rem;
	}
	.secret {
		color: color-mix(in srgb, #cf5b58 60%, var(--text));
	}
</style>
