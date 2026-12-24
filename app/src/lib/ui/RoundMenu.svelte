<script lang="ts">
	import DiceIcon from './DiceIcon.svelte';

	/** Bouton rond en bas de l'écran du téléphone : il déplie quelques gestes au-dessus de la page assombrie. */
	let { label, items }: { label: string; items: { label: string; run: () => void }[] } = $props();
	const uid = $props.id();
	let menu: HTMLElement | undefined = $state();
</script>

<button type="button" class="round" popovertarget={uid} aria-label={label} title={label}><DiceIcon /></button>
<div popover id={uid} class="menu" role="group" aria-label={label} bind:this={menu}>
	{#each items as i (i.label)}<button type="button" class="btn" onclick={() => { menu!.hidePopover(); i.run(); }}>{i.label}</button>{/each}
	<button type="button" class="round close" popovertarget={uid} popovertargetaction="hide" aria-label="Fermer">✕</button>
</div>

<style>
	.round {
		display: none;
		place-items: center;
		width: 60px;
		height: 60px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: var(--acc);
		color: var(--onacc);
		box-shadow: 0 8px 28px rgb(0 0 0 / 0.45);
		cursor: pointer;
	}
	.round:not(.close),
	.menu {
		position: fixed;
		z-index: 21;
		inset: auto max(16px, env(safe-area-inset-right)) calc(max(16px, env(safe-area-inset-bottom)) + var(--nav-h)) auto;
	}
	.menu {
		margin: 0;
		padding: 0;
		border: 0;
		background: none;
		overflow: visible;
		flex-direction: column;
		align-items: flex-end;
		gap: 12px;
	}
	.menu::backdrop {
		background: rgb(0 0 0 / 0.6);
	}
	.btn {
		border-radius: 999px;
		background: var(--panel);
	}
	.close {
		border: 1px solid var(--acc);
		background: var(--panel);
		color: var(--text);
		font-size: 1.125rem;
	}
	@media (max-width: 760px) {
		.round {
			display: grid;
		}
		.menu:popover-open {
			display: flex;
		}
	}
</style>
