<script lang="ts">
	import type { Snippet } from 'svelte';
	import CodexLink from './CodexLink.svelte';
	import { folds } from './folds.svelte.ts';
	import { str } from './powers.ts';
	import RemoveButton from './RemoveButton.svelte';
	import Star from './Star.svelte';
	import type { Answer } from './xp.ts';

	/** Une ligne de pouvoir : nom (ou liste de choix), coût et durée toujours visibles, description dépliable. */
	interface Props {
		/** Nom affiché ; le changer déplie la description. */
		name: string;
		tag?: string;
		/** Remplace le nom par un champ ou une liste. */
		head?: Snippet;
		/** Libellé et valeur, sur la ligne toujours visible. */
		facts?: [label: string, value: unknown][];
		/** Titre (facultatif) et texte, une fois déplié. */
		texts?: [title: string, text: unknown][];
		children?: Snippet;
		/** Son entrée du Codex : onglet, et groupe qui départage deux noms identiques. */
		codex?: [tab: string, within?: string];
		/** Avec une étoile, pour le montrer en Mode séance (voir powerKey). */
		power?: string;
		/** Ce que le bouton supprime ; sans lui, pas de bouton. */
		what?: string;
		onremove?: () => void;
		/** Plusieurs façons de le supprimer (voir RemoveButton). */
		answers?: () => Answer[] | undefined;
		/** Description repliée au départ (textes de référence). */
		closed?: boolean;
	}
	let { name, tag, head, facts = [], texts = [], children, codex, power, what = name, onremove, answers, closed = false }: Props = $props();

	const line = $derived(facts.filter(([, v]) => str(v)));
	const body = $derived(texts.filter(([, v]) => str(v)));
	// svelte-ignore state_referenced_locally
	const first = name;
	let open = $derived((folds.all ?? !closed) || name !== first);
	const bullets = (v: unknown) => str(v).replace(/\s*•\s*/g, '\n• ').trim();
</script>

<div class={['entry', { removable: head && onremove }]}>
	<div class="row">
		{#if head}<div class="choose">{@render head()}</div>{:else}<h3>{name}{#if tag}<span>{tag}</span>{/if}</h3>{/if}
		{#if codex}<CodexLink tab={codex[0]} within={codex[1]} {name} />{/if}
		{#if power}<Star {power} {name} />{/if}
		{#if onremove}<RemoveButton {what} {onremove} {answers} />{/if}
	</div>
	{@render children?.()}
	{#if body.length}
		<details bind:open>
			<summary>
				{#each line as [label, value] (label)}<span><i>{label}</i> {value}</span>{:else}Description{/each}
			</summary>
			{#each body as [title, text], i (i)}
				{#if title}<h4>{title}</h4>{/if}
				<p>{bullets(text)}</p>
			{/each}
		</details>
	{:else if line.length}
		<p class="line">{#each line as [label, value] (label)}<span><i>{label}</i> {value}</span>{/each}</p>
	{/if}
</div>

<style>
	.entry {
		display: flex;
		flex-direction: column;
		gap: 8px;
		min-width: 0;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}
	.choose {
		flex: 1 1 200px;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.choose > :global(*) {
		flex: 1 1 180px;
		width: auto;
	}
	h3 {
		flex: 1;
	}
	h3 span {
		margin-left: 10px;
		font: 400 0.875rem var(--body);
		color: var(--sub);
	}
	summary,
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 18px;
		margin: 0;
		font-size: 0.9375rem;
		line-height: 1.45;
		color: var(--text2);
	}
	summary {
		position: relative;
		width: fit-content;
		min-height: 44px;
		padding-left: 18px;
		cursor: pointer;
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary::before {
		content: '›';
		position: absolute;
		left: 2px;
		font-size: 1.125rem;
		color: var(--sub);
		transition: transform 0.25s;
	}
	details[open] > summary::before {
		transform: rotate(90deg);
	}
	summary:hover {
		color: var(--text);
	}
	i {
		font-style: normal;
		color: var(--sub);
	}
	h4 {
		margin: 12px 0 0;
		font: 400 1.0625rem var(--disp);
		color: var(--acc2);
	}
	details p {
		margin: 6px 0 10px 5px;
		padding-left: 14px;
		border-left: 1px solid color-mix(in srgb, var(--acc) 62%, var(--bg));
		max-width: 75ch;
		line-height: 1.55;
		color: var(--text2);
		white-space: pre-line;
		text-align: justify;
		hyphens: auto;
	}
	@media (max-width: 760px) {
		details p {
			text-align: left;
			hyphens: manual;
		}
		/* Le nom et sa croix sur la même ligne ; le Codex et l'étoile dessous. */
		.removable .choose {
			flex-basis: calc(100% - 52px);
		}
		.removable .row > :global(:is(a, .star)) {
			order: 1;
		}
	}
</style>
