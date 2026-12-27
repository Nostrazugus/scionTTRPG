<script lang="ts">
	import RemoveButton from '#lib/fiche/RemoveButton.svelte';
	import Rich from './Rich.svelte';
	import Txt from './Txt.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { newDefi, TYPES_DEFI, type Defi } from './registre.ts';

	/** Défis Storypath d'une quête ou d'une scène. */
	let { c, e }: { c: Campaign; e: { defis: Defi[] } } = $props();
	let open = $state(-1);
</script>

<section class="card">
	<div class="head">
		<h2>Défis Storypath</h2>
		{#if !c.archived}<button type="button" class="btn quiet" onclick={() => (open = e.defis.push(newDefi()) - 1)}>Ajouter un défi</button>{/if}
	</div>
	<details>
		<summary>Rappel des règles</summary>
		<p class="sub">Difficulté : succès à racheter. Complications : à racheter, ou subies. Un échec donne une Consolation, généralement +1 Momentum. Une action complexe demande des jalons, un par intervalle réussi ; 3 Momentum ajoutent un intervalle.</p>
	</details>
	{#if e.defis.length}
		<ul class="lines">
			{#each e.defis as d, i (d)}
				<li>
					{#if open === i && !c.archived}
						<div class="stack edit">
							<div class="two"><Txt label="Titre" bind:value={d.titre} /><Txt label="Type d’action" bind:value={d.type} options={TYPES_DEFI} /></div>
							<div class="two"><Txt label="Difficulté" bind:value={d.difficulte} ph="2" /><Txt label="Complication" bind:value={d.complication} ph="1 : la vision revient" /></div>
							<Txt label="Jalons et intervalles, pour une action complexe" bind:value={d.structure} ph="3 jalons, intervalle 1 h, 5 intervalles" />
							<Txt label="Description" bind:value={d.description} area />
							<Txt label="Pouvoirs utiles" bind:value={d.pouvoirs} area />
							<div class="row"><button type="button" class="btn" onclick={() => (open = -1)}>Terminé</button><RemoveButton what="ce défi" onremove={() => { e.defis.splice(i, 1); open = -1; }} /></div>
						</div>
					{:else}
						<div class="stack">
							<span>{d.titre || 'Défi sans titre'}</span>
							<span class="sub">{[d.type, d.structure].filter(Boolean).join(' · ')}</span>
							<Rich {c} text={[d.description, d.pouvoirs && `Pouvoirs utiles : ${d.pouvoirs}`].filter(Boolean).join('\n')} />
						</div>
						<span class="row">
							{#if d.difficulte}<span class="chip">Difficulté {d.difficulte}</span>{/if}
							{#if d.complication}<span class="chip">Complication {d.complication}</span>{/if}
							{#if !c.archived}<button type="button" class="btn quiet" aria-label="Modifier le défi {d.titre}" onclick={() => (open = i)}>Modifier</button>{/if}
						</span>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.stack.edit {
		flex: 1;
		gap: 12px;
	}
</style>
