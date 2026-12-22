<script lang="ts">
	import Backup from './Backup.svelte';
	import Generator from './Generator.svelte';
	import Tables from './Tables.svelte';
	import Versions from './Versions.svelte';
	import type { Campaign } from './campaign.svelte.ts';

	let { c, id }: { c: Campaign; id: string } = $props();
	const tables = $derived(id === 'tables');
</script>

<div class="row" role="group" aria-label="Outil">
	<button type="button" class={['btn', tables ? 'quiet' : 'on']} aria-pressed={!tables} onclick={() => c.go('outils')}>Générateur</button>
	<button type="button" class={['btn', tables ? 'on' : 'quiet']} aria-pressed={tables} onclick={() => c.go('outils', 'tables')}>Tables aléatoires et sauvegarde</button>
</div>
{#if tables}
	<div class="two"><Tables {c} /><div class="col"><Versions {c} /><Backup {c} /></div></div>
{:else}<Generator {c} />{/if}

<style>
	.col {
		display: flex;
		flex-direction: column;
		gap: 20px;
		min-width: 0;
	}
</style>
