<script lang="ts" module>
	/** Une information du bloc replié : libellé discret, puis valeur. */
	export interface Fact {
		label?: string;
		value?: string | number;
		color?: string;
		strong?: boolean;
		struck?: boolean;
		/** État (« réussi », « échoué »), entre le libellé et la valeur. */
		state?: { text: string; color: string };
		/** Petite case devant la valeur : sa couleur, ou vide si elle n'est pas cochée. */
		box?: string;
	}
</script>

<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { blocs } from './folds.svelte.ts';

	/** Un bloc de la fiche. Replié, il montre l'essentiel sans rien laisser modifier. */
	interface Props {
		/** Retenu avec l'état replié ou non : à ne pas changer. */
		id: string;
		title: string;
		/** Explication cachée derrière le petit (?). */
		help?: string;
		/** Lignes du bloc replié ; les champs vides n'y sont pas. */
		resume: Fact[][];
		empty?: string;
		/** Remplace le titre par un champ quand le bloc est ouvert. */
		head?: Snippet;
		/** À droite du titre quand le bloc est ouvert. */
		aside?: Snippet;
		/** Sans carte : filets horizontaux (Identité, au-dessus des onglets) ; hors de « Tout déplier / Tout replier ». */
		bare?: boolean;
		/** Ouvert tant que le joueur n'y a pas touché. */
		start?: boolean;
		children: Snippet;
	}
	let { id, title, help, resume, empty = 'Rien pour l’instant', head, aside, bare = false, start = true, children }: Props = $props();

	const open = $derived(blocs.isOpen(id, start));
	const lines = $derived(resume.filter((l) => l.length));
	let helping = $state(false);
	$effect(() => {
		// « Tout déplier / Tout replier » ne vaut que sous les onglets : l'Identité garde ses propres flèches.
		if (bare) return;
		const args = [id, start] as const;
		return untrack(() => blocs.show(...args));
	});
</script>

<section class={{ card: !bare, bare, closed: !open }}>
	<div class="bar">
		<!-- <details> plutôt qu'un bouton : il marche aussi quand la fiche est en lecture seule. -->
		<details class={['fold', { alone: open && head }]} bind:open={() => open, (v) => v !== open && blocs.set(id, v)}>
			<summary aria-label={open && head ? `Replier ${title}` : undefined}>{#if !(open && head)}<h2>{title}</h2>{/if}</summary>
		</details>
		{#if open}
			{#if head}<div class="head-field">{@render head()}</div>{/if}
			{#if help}
				<details class="help" bind:open={helping}><summary aria-label="Aide : {title}"><span aria-hidden="true">?</span></summary></details>
			{/if}
			{#if aside}<div class="aside">{@render aside()}</div>{/if}
		{:else}
			<div class="resume">
				{#each lines as line, i (i)}
					<p>
						{#each line as f, n (n)}
							<span class="fact">
								{#if f.box !== undefined}<span class="box" style={f.box && `background: ${f.box}; border-color: ${f.box}`}></span>{/if}
								{#if f.label}<span>{f.label}</span>{/if}
								{#if f.state}<b style="color: {f.state.color}">{f.state.text}</b>{/if}
								{#if f.value !== undefined}<span class={['value', { strong: f.strong, struck: f.struck }]} style={f.color && `color: ${f.color}`}>{f.value}</span>{/if}
							</span>
						{/each}
					</p>
				{:else}
					<p>{empty}</p>
				{/each}
			</div>
		{/if}
	</div>
	{#if open}
		{#if help && helping}<p class="hint">{help}</p>{/if}
		{@render children()}
	{/if}
</section>

<style>
	/* Le résumé passe sous le titre dès que le bloc est étroit, quel que soit l'écran. */
	section {
		container-type: inline-size;
	}
	.closed.card {
		padding-block: 4px;
	}
	.bare {
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding-bottom: 22px;
		border-top: 1px solid var(--line);
	}
	.bare.closed {
		padding-bottom: 0;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 12px;
		min-width: 0;
	}
	.card:not(.closed) > .bar {
		margin-block: -6px;
	}
	summary {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 44px;
		cursor: pointer;
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	.fold {
		min-width: 0;
		margin-left: -6px;
	}
	.fold summary::before {
		content: '›';
		flex-shrink: 0;
		width: 16px;
		text-align: center;
		font: 400 1.25rem/1.5rem var(--disp);
		color: var(--acc2);
		transition: transform 0.25s;
	}
	.fold[open] summary::before {
		transform: rotate(90deg);
	}
	.alone summary {
		width: 32px;
	}
	h2 {
		min-width: 0;
		font-size: 1.625rem;
		color: var(--acc2);
		overflow-wrap: anywhere;
	}
	.closed h2,
	.bare h2 {
		font-size: 1.25rem;
		white-space: nowrap;
	}
	.head-field {
		flex: 1 1 200px;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.help summary {
		justify-content: center;
		width: 44px;
		margin-left: -12px;
	}
	.help span {
		width: 24px;
		height: 24px;
		border-radius: 50%;
		border: 1px solid var(--line2);
		display: grid;
		place-items: center;
		font-size: 0.875rem;
		color: var(--sub);
	}
	.help[open] span,
	.help summary:hover span {
		border-color: var(--acc);
		color: var(--acc2);
	}
	.aside {
		margin-left: auto;
	}
	.closed > .bar {
		display: grid;
		grid-template-columns: 253px minmax(0, 1fr);
		align-items: start;
	}
	.resume {
		padding-block: 9px;
	}
	/* Sur une seule ligne, quel que soit l'écran. */
	.bare.closed > .bar {
		display: flex;
		flex-wrap: nowrap;
	}
	/* Le titre garde sa place : c'est le résumé qui se raccourcit. */
	.bare .fold {
		flex-shrink: 0;
	}
	.bare .resume {
		min-width: 0;
		padding-block: 9px;
	}
	.bare .resume p {
		display: block;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.bare .fact + .fact::before {
		content: '\00a0· ';
	}
	.resume p {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0 20px;
		font-size: 0.9375rem;
		line-height: 1.625rem;
		color: var(--muted);
	}
	.fact {
		overflow-wrap: anywhere;
	}
	.value {
		color: var(--text);
	}
	.strong,
	b {
		font-weight: 600;
	}
	.struck {
		color: var(--muted);
		text-decoration: line-through;
	}
	.box {
		display: inline-block;
		width: 12px;
		height: 12px;
		margin-right: 4px;
		border-radius: 4px;
		border: 1.5px solid var(--line2);
	}
	@container (max-width: 640px) {
		.closed > .bar {
			grid-template-columns: minmax(0, 1fr);
		}
		.resume {
			padding: 0 0 12px 22px;
		}
		.bare .resume {
			padding: 9px 0;
		}
	}
</style>
