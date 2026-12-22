<script lang="ts">
	import type { Campaign } from './campaign.svelte.ts';
	import { citations } from './registre.ts';

	/** Un texte du registre, où [[Nom]] mène à l'élément de ce nom. */
	let { c, text, label }: { c: Campaign; text: string; label?: string } = $props();
</script>

{#if text.trim()}
	<div class="stack">
		{#if label}<h3>{label}</h3>{/if}
		<p class={['prose', { sub: label }]}>{#each citations(text.trim()) as p, i (i)}{#if p.cited}{const item = $derived(c.named(p.text))}{#if item}<button type="button" class="go" onclick={() => c.go(item.kind, item.id)}>{p.text}</button>{:else}<span title="Rien ne porte ce nom dans le registre">{p.text}</span>{/if}{:else}{p.text}{/if}{/each}</p>
	</div>
{/if}
