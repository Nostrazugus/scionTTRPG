<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fly } from 'svelte/transition';
	import AnimatedTabs from '#lib/ui/AnimatedTabs.svelte';

	/** Les onglets sur une seule ligne, collée en haut de l'écran dès que les vrais sont passés. */
	interface Item {
		id: string;
		label: string;
		badge?: number;
	}
	interface Props {
		families: Item[];
		family: string;
		sections: Item[];
		section: string;
		/** Les onglets de la page : la ligne apparaît quand ils ne sont plus visibles. */
		tabs: HTMLElement | undefined;
		onfamily: (id: string) => void;
		onsection: (id: string) => void;
		children?: Snippet;
	}
	let { families, family, sections, section, tabs, onfamily, onsection, children }: Props = $props();
	let stuck = $state(false);
	function measure() {
		if (tabs) stuck = tabs.getBoundingClientRect().bottom < 60;
	}
	$effect(() => {
		void tabs;
		measure();
	});
	const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
</script>

<svelte:window onscroll={measure} onresize={measure} />

{#if stuck}
	<nav class="stuck" aria-label="Sections de la fiche, raccourci" transition:fly={{ y: -16, duration: calm ? 0 : 180 }}>
		<div>
			<span class="pick">
				<select aria-label="Famille de sections" value={family} onchange={(e) => onfamily(e.currentTarget.value)}>
					{#each families as f (f.id)}<option value={f.id}>{f.label}{f.badge ? ` (${f.badge})` : ''}</option>{/each}
				</select>
			</span>
			<div class="tabs"><AnimatedTabs items={sections} value={section} label="Sections" variant="underline" idPrefix="ligne" onchange={onsection} /></div>
			{@render children?.()}
		</div>
	</nav>
{/if}

<style>
	.stuck {
		position: fixed;
		z-index: 19;
		inset: var(--bar-h) 0 auto;
		background: var(--panel);
		border-bottom: 1px solid var(--line2);
	}
	.stuck > div {
		display: flex;
		align-items: center;
		gap: 12px;
		max-width: 1280px;
		margin: 0 auto;
		padding: 6px clamp(12px, 5vw, 72px);
	}
	.pick {
		position: relative;
		flex-shrink: 0;
	}
	.pick::after {
		content: '⌄';
		position: absolute;
		right: 14px;
		top: 9px;
		color: var(--onacc);
		pointer-events: none;
	}
	select {
		appearance: none;
		min-height: 44px;
		max-width: 44vw;
		padding: 0 34px 0 14px;
		border: 0;
		border-radius: 12px;
		background: var(--acc);
		color: var(--onacc);
		font: 600 0.9375rem var(--body);
		text-overflow: ellipsis;
		cursor: pointer;
	}
	option {
		background: var(--panel);
		color: var(--text);
	}
	.tabs {
		flex: 1;
		min-width: 0;
	}
	@media print {
		.stuck {
			display: none;
		}
	}
</style>
