<script lang="ts" module>
	import type { Campaign, Item } from './campaign.svelte.ts';
	/** Façon de ranger la liste : par groupes, ou en n'en gardant qu'une partie. */
	export interface Mode {
		label: string;
		group?: (i: Item) => string;
		keep?: (i: Item) => boolean;
		/** Range chaque élément sous celui qui le contient. */
		parent?: (i: Item) => string | undefined;
		/** Quand ce tri ne garde rien. */
		none?: string;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import EyeOff from '#lib/ui/EyeOff.svelte';
	import { fill } from '#lib/ui/fill.ts';
	import Picture from '#lib/ui/Picture.svelte';
	import { nested } from './registre.ts';
	import type { Revealable } from './reveal.ts';
	import RevealTo from './RevealTo.svelte';

	/** Liste de gauche d'un onglet. */
	interface Props {
		title: string;
		items: Item[];
		modes: Mode[];
		selected?: string;
		/** Le bouton en haut à droite ; aucun dans un registre en lecture seule. */
		action?: string | false;
		onaction?: () => void;
		/** Action secondaire : un petit signe discret, son nom au survol. */
		icon?: string;
		onopen: (id: string) => void;
		empty: string;
		/** Image de chaque élément, s'il en a une. */
		picture?: (id: string) => string | undefined;
		/** Ces éléments se révèlent aux joueurs : un œil barré marque ceux qui ne le sont pas encore. */
		reveal?: { c: Campaign; kind: Revealable };
		/** Avant la liste. */
		first?: Snippet;
	}
	let { title, items, modes: own, selected, action, onaction, icon, onopen, empty, picture, reveal, first }: Props = $props();
	const modes = $derived<Mode[]>(reveal?.c.journalRead ? [...own, { label: 'À révéler', keep: (i) => !!i.veiled, none: 'Tout est déjà révélé.' }] : own);
	let mode = $state(0);
	/** L'élément dont la fenêtre « Révéler aux joueurs » est ouverte, sans quitter la liste. */
	let revealing = $state('');
	const target = $derived(reveal && revealing ? reveal.c.get(reveal.kind, revealing) : undefined);
	const groups = $derived.by(() => {
		const { keep, group, parent = () => undefined } = modes[mode];
		const shown = keep ? items.filter(keep) : items;
		if (!group) return [{ name: '', rows: nested(shown, parent) }];
		const names = [...new Set(shown.map(group))].sort((a, b) => a.localeCompare(b, 'fr'));
		return names.map((name) => ({ name, rows: shown.filter((i) => group(i) === name).map((item) => ({ item, depth: 0 })) }));
	});
	const pictured = $derived(!!picture && items.some((i) => picture(i.id)));
	const count = $derived(groups.reduce((n, g) => n + g.rows.length, 0));

	let rows: HTMLElement | undefined = $state();
	// L'élément ouvert est toujours visible dans la liste, sans faire bouger la page.
	$effect(() => {
		void [selected, mode];
		const on = rows?.querySelector('[aria-current]');
		if (!on) return;
		const [box, at] = [rows!.getBoundingClientRect(), on.getBoundingClientRect()];
		if (at.top < box.top || at.bottom > box.bottom) rows!.scrollTop += at.top - box.top - box.height / 3;
	});
</script>

<nav class="card list" aria-label={title} {@attach fill}>
	<div class="head"><h2>{title}</h2>{#if action && icon}<button type="button" class="icon" title={action} aria-label={action} onclick={onaction}>{icon}</button>{:else if action}<button type="button" class="btn" onclick={onaction}>{action}</button>{/if}</div>
	<div class="row" role="group" aria-label="Ranger la liste">
		{#each modes as m, i (m.label)}<button type="button" class={['btn', i === mode ? 'on' : 'quiet']} aria-pressed={i === mode} onclick={() => (mode = i)}>{m.label}</button>{/each}
	</div>
	<div class="rows" bind:this={rows}>
		{@render first?.()}
		{#each groups as g (g.name)}
			{#if g.name}<h3>{g.name}</h3>{/if}
			<ul>
				{#each g.rows as { item: i, depth } (i.id)}
					<li style:margin-left="{Math.min(depth, 4) * 24}px" aria-level={depth ? depth + 1 : undefined}>
						<button type="button" class={['item', { on: i.id === selected, veiled: i.veiled }]} aria-current={i.id === selected || undefined} onclick={() => onopen(i.id)}>
							{#if pictured}<Picture path={picture!(i.id)} name={i.title} />{/if}
							<span class="text">
								<span>{i.title}</span>
								<span class="sub">{i.sub}{#if i.hidden}{i.sub && ' · '}<span class="secret">inconnu des PJ</span>{/if}</span>
								{#if i.only}<span class="sub">révélé à {i.only}</span>{/if}
							</span>
						</button>
						{#if i.veiled && reveal}
							{#if reveal.c.archived}<span class="eye" role="img" aria-label="Pas encore révélé dans le Journal" title="Pas encore révélé dans le Journal"><EyeOff /></span>
							{:else}<button type="button" class="eye" title="Pas encore révélé dans le Journal. Clique pour le révéler." aria-label="{i.title} : pas encore révélé dans le Journal. Révéler aux joueurs" onclick={() => (revealing = i.id)}><EyeOff /></button>{/if}
						{/if}
					</li>
				{/each}
			</ul>
		{/each}
		{#if !count}<p class="sub">{items.length ? (modes[mode].none ?? 'Rien dans ce tri.') : empty}</p>{/if}
	</div>
</nav>
{#if reveal && target}{#key target.id}<RevealTo c={reveal.c} kind={reveal.kind} e={target} onclose={() => (revealing = '')} />{/key}{/if}

<style>
	.list {
		padding: 20px;
	}
	.icon {
		width: 44px;
		height: 44px;
		margin: -4px -8px -4px 0;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: none;
		font-size: 1.25rem;
		color: var(--sub);
		cursor: pointer;
	}
	.icon:hover {
		color: var(--text);
	}
	.row {
		gap: 6px;
	}
	.row .btn {
		padding: 0 12px;
		font-size: 0.875rem;
	}
	.rows {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	/* À côté de ce qui est ouvert : les lignes défilent seules, le titre et le tri restent. */
	@media (min-width: 761px) {
		.list {
			max-height: max(320px, calc(var(--room, 100vh) - 16px));
			padding: 16px 20px;
			gap: 12px;
		}
		.rows {
			min-height: 0;
			margin: -4px -12px -8px -4px;
			padding: 4px 12px 8px 4px;
			overflow-y: auto;
			overscroll-behavior: contain;
			scrollbar-width: thin;
			scrollbar-color: var(--line2) transparent;
		}
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	li {
		position: relative;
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
	.item.veiled {
		padding-right: 46px;
	}
	.eye {
		position: absolute;
		top: 0;
		right: 0;
		bottom: 0;
		width: 44px;
		min-height: 44px;
		padding: 0;
		border: 0;
		border-radius: 14px;
		background: none;
		display: grid;
		place-items: center;
		color: var(--sub);
	}
	button.eye {
		cursor: pointer;
	}
	button.eye:hover {
		color: var(--text);
	}
	.item .sub {
		font-size: 0.8125rem;
	}
	.secret {
		color: color-mix(in srgb, #cf5b58 60%, var(--text));
	}
</style>
