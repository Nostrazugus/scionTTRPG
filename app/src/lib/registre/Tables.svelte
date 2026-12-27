<script lang="ts">
	import RemoveButton from '#lib/fiche/RemoveButton.svelte';
	import Txt from './Txt.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { draw, entries, newId } from './registre.ts';

	let { c }: { c: Campaign } = $props();
	const tables = $derived(c.v2.tables);
	/** Dernier tirage : la table, le texte, et s'il a été gardé. */
	let result = $state<{ id: string; text: string; kept: boolean } | null>(null);
	let editing = $state('');

	function roll(id: string) {
		const t = tables.find((x) => x.id === id)!;
		result = { id, text: draw(t, result?.id === id ? result.text : ''), kept: false };
	}
	function add() {
		const t = { id: newId('table'), nom: '', entrees: '' };
		tables.push(t);
		editing = t.id;
	}
	function keep() {
		if (!result) return;
		const name = tables.find((t) => t.id === result!.id)?.nom.trim();
		c.v2.rapides.push({ id: newId('note'), at: new Date().toISOString(), texte: `${name ? `${name} : ` : ''}${result.text}`, seance: c.session?.id ?? '' });
		result.kept = true;
	}
</script>

<section class="card">
	<div class="head"><h2>Tables aléatoires</h2>{#if !c.archived}<button type="button" class="btn primary" onclick={add}>Nouvelle table</button>{/if}</div>
	{#if tables.length}
		<ul class="lines">
			{#each tables as t (t.id)}
				{const count = $derived(entries(t).length)}
				<li>
					<div class="stack"><span>{t.nom.trim() || 'Table sans nom'}</span><span class="sub">{count} entrée{count > 1 ? 's' : ''}</span></div>
					<div class="row">
						{#if !c.archived}<button type="button" class="btn quiet" aria-expanded={editing === t.id} aria-label="Modifier {t.nom || 'la table'}" onclick={() => (editing = editing === t.id ? '' : t.id)}>{editing === t.id ? 'Terminé' : 'Modifier'}</button>{/if}
						<button type="button" class="btn" disabled={!count} aria-label="Tirer dans {t.nom || 'la table'}" onclick={() => roll(t.id)}>Tirer</button>
					</div>
					{#if editing === t.id && !c.archived}
						<div class="edit stack">
							<Txt label="Nom de la table" bind:value={t.nom} ph="Rumeurs de Montpellier" />
							<Txt label="Entrées, une par ligne" bind:value={t.entrees} area />
							<div class="end"><RemoveButton what={t.nom || 'la table'} onremove={() => (c.v2.tables = tables.filter((x) => x.id !== t.id))} /></div>
						</div>
					{/if}
					{#if result?.id === t.id}
						<div class="edit stack" role="status">
							<p class="drawn">{result.text}</p>
							<div class="row">
								<button type="button" class="btn quiet" onclick={() => roll(t.id)}>Tirer encore</button>
								{#if !c.archived}<button type="button" class="btn quiet" disabled={result.kept} onclick={keep}>{result.kept ? 'Gardé dans les notes de séance ✓' : 'Garder en note'}</button>{/if}
							</div>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="sub">Aucune table.{c.archived ? '' : ' Crée-en une pour tes rumeurs, tes noms ou tes imprévus, et tire une entrée au hasard en pleine séance.'}</p>
	{/if}
</section>

<style>
	.edit {
		flex-basis: 100%;
		gap: 12px;
		padding: 16px;
		border-radius: 14px;
		background: var(--bg);
	}
	.end {
		align-self: flex-end;
	}
	.drawn {
		font: 400 1.125rem/1.5 var(--disp);
	}
</style>
