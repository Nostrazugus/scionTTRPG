<script lang="ts">
	import Bloc, { type Fact } from './Bloc.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import RemoveButton from './RemoveButton.svelte';

	let { editor }: { editor: SheetEditor } = $props();
	const d = $derived(editor.data);
</script>

<Bloc id="rituels" title="Rituels" empty="Aucun Rituel" resume={[d.rituels.filter((r) => r.nom).map((r) => ({ label: `${r.etapes.length} étape${r.etapes.length > 1 ? 's' : ''}`, value: r.nom }))]}>
	{#each d.rituels as r, i (r)}
		<div class="entry rite">
			<div class="top">
				<input class="plain" type="text" bind:value={r.nom} placeholder="Nom du Rituel" aria-label="Nom du Rituel" />
				<RemoveButton what={r.nom || 'ce Rituel'} onremove={() => d.rituels.splice(i, 1)} />
			</div>
			<ol>
				{#each { length: r.etapes.length }, n (n)}
					<li>
						<textarea class="plain" bind:value={r.etapes[n]} aria-label="Étape {n + 1}, {r.nom || 'Rituel'}"></textarea>
						<RemoveButton what="l’étape {n + 1}" onremove={() => r.etapes.splice(n, 1)} />
					</li>
				{/each}
			</ol>
			<button type="button" class="btn edit-only" onclick={() => r.etapes.push('')}>Ajouter une étape</button>
		</div>
	{:else}
		<p class="hint">Aucun Rituel.</p>
	{/each}
	<button type="button" class="btn edit-only" onclick={() => d.rituels.push({ nom: '', etapes: [''] })}>Ajouter un Rituel</button>
</Bloc>

<style>
	.rite,
	ol {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	ol {
		margin: 0;
		padding: 0;
		counter-reset: step;
		list-style: none;
	}
	.top,
	li {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	li::before {
		counter-increment: step;
		content: counter(step);
		width: 24px;
		padding-top: 10px;
		font: 400 1.25rem var(--disp);
		color: var(--acc2);
	}
	/* Une ligne : texte au milieu du champ, comme un champ simple. */
	li .plain {
		min-height: 44px;
		padding-block: 10px;
	}
	.plain {
		flex: 1 1 200px;
		width: auto;
	}
</style>
