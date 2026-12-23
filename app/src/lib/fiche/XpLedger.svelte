<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Choice from './Choice.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import { blocs } from './folds.svelte.ts';
	import RemoveButton from './RemoveButton.svelte';
	import { APPROCHES, ATTR_NAMES, COMPETENCES } from './sheet.ts';
	import { canRaise, changeApproche, gain, prices, raise, refund, removeGain, spend, traitLevel, undetailed, undetailedGains, xpLeft, type Raised } from './xp.ts';

	/** Gains et dépenses d'XP, chacun repliable, et de quoi en ajouter. */
	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
	}
	let { editor, lists }: Props = $props();
	const d = $derived(editor.data);

	const list = $derived(prices(lists));
	let nature = $state('');
	let target = $state('');
	let detail = $state('');
	const price = $derived(list.find((p) => p.nature === nature));
	const left = $derived(xpLeft(d));
	const rest = $derived(undetailed(d));

	const kind = $derived(({ Attribut: 'attr', Compétence: 'comp' } as Record<string, Raised['kind']>)[nature]);
	const traits = $derived((kind === 'attr' ? Object.entries(ATTR_NAMES) : kind === 'comp' ? COMPETENCES : []).map(([key, name]) => {
		const t = { kind, key };
		const level = traitLevel(d, t);
		return { value: key, label: canRaise(d, t) ? `${name}, de ${level} à ${level + 1}` : `${name}, au maximum`, disabled: !canRaise(d, t) };
	}));
	const targets = $derived(kind ? traits : nature === 'Approche Favorite' ? APPROCHES.map((a) => ({ value: a.key, label: a.name, disabled: a.key === d.approche })) : null);
	const ready = $derived(!!price && price.cost <= left && (!targets || !!target));

	function buy() {
		if (!price) return;
		const { cost } = price;
		if (kind) editor.notice = raise(d, { kind, key: target }, cost);
		else {
			if (targets) changeApproche(d, target, cost);
			else spend(d, { nature, detail: detail.trim(), cout: cost });
			editor.notice = `${nature} : ${cost} XP dépensés, il en reste ${xpLeft(d)}.`;
		}
		nature = target = detail = '';
	}
	let gainLabel = $state('');
	let gained = $state<number | null>(null);
	const restGained = $derived(undetailedGains(d));
	function earn() {
		const n = Math.floor(gained ?? 0);
		gain(d, gainLabel.trim(), n);
		editor.notice = `${n} XP ajoutés : total ${d.xpTotale}, reste ${xpLeft(d)}.`;
		gainLabel = '';
		gained = null;
	}
	const day = (iso: string) => iso.split('-').reverse().join('/');
</script>

{#snippet fold(id: string, title: string, total: number, body: Snippet)}
	<!-- <details> : se replie aussi quand la fiche est en lecture seule. -->
	<details bind:open={() => blocs.isOpen(id), (v) => v !== blocs.isOpen(id) && blocs.set(id, v)}>
		<summary><h3>{title}</h3><span class="cost">{total} XP</span></summary>
		<div class="ledger">{@render body()}</div>
	</details>
{/snippet}

{#snippet gains()}
	{#if d.xpGains.length || restGained}
		<ul>
			{#each d.xpGains as x (x.id)}
				<li>
					<span class="date">{day(x.date)}</span>
					<span class="what"><b>{x.label || 'Gain'}</b></span>
					<span class="cost">+{x.montant} XP</span>
					<RemoveButton said="{x.montant} XP gagnés" what="ce gain de {x.montant} XP, et le retirer du total" onremove={() => removeGain(d, x)} />
				</li>
			{/each}
			{#if restGained}
				<li><span class="date"></span><span class="what"><span>Déjà gagnés, sans détail</span></span><span class="cost">{restGained} XP</span></li>
			{/if}
		</ul>
	{:else}
		<p class="hint">Aucun gain pour l’instant.</p>
	{/if}
	<div class="buy edit-only">
		<label class="field">Nouveau gain <input type="text" bind:value={gainLabel} placeholder="Séance 12" /></label>
		<label class="field">XP gagnée <input type="number" min="1" inputmode="numeric" bind:value={gained} placeholder="0" /></label>
		<button type="button" class="btn primary" disabled={!((gained ?? 0) >= 1)} onclick={earn}>Ajouter au total</button>
	</div>
{/snippet}

{#snippet expenses()}
	{#if d.xpDepenses.length || rest}
		<ul>
			{#each d.xpDepenses as x (x.id)}
				<li>
					<span class="date">{day(x.date)}</span>
					<span class="what"><b>{x.nature}</b>{#if x.detail}<span>{x.detail}</span>{/if}</span>
					<span class="cost">{x.cout} XP</span>
					<RemoveButton said={x.nature} what="{x.nature} et reprendre {x.cout} XP" onremove={() => refund(d, x)} />
				</li>
			{/each}
			{#if rest}
				<li><span class="date"></span><span class="what"><span>Déjà dépensés, sans détail</span></span><span class="cost">{rest} XP</span></li>
			{/if}
		</ul>
	{:else}
		<p class="hint">Aucune dépense pour l’instant.</p>
	{/if}

	{#if list.length}
		<div class="buy edit-only">
			<div class="field">
				Nouvelle dépense
				<Choice label="Nouvelle dépense" value={nature} options={list.map((p) => ({ value: p.nature, label: `${p.nature} — ${p.cost} XP` }))} placeholder="— Améliorer quoi ? —" accent onpick={(v) => { nature = v; target = ''; }} />
			</div>
			{#if price}
				{#if targets}
					<div class="field">Lequel ? <Choice label="{nature} à améliorer" value={target} options={targets} onpick={(v) => (target = v)} /></div>
				{:else}
					<label class="field">Précision <input type="text" bind:value={detail} placeholder="Nom, facultatif" /></label>
				{/if}
				<button type="button" class="btn primary" disabled={!ready} onclick={buy}>Dépenser {price.cost} XP</button>
				<p class="hint">{price.text}. {left >= price.cost ? `Il te restera ${left - price.cost} XP.` : `Il te manque ${price.cost - left} XP.`}</p>
			{/if}
		</div>
	{/if}
{/snippet}

<div>
	{@render fold('xp-gains', 'Gains', d.xpTotale, gains)}
	{@render fold('xp-depenses', 'Dépenses', d.xpDepensee, expenses)}
</div>

<style>
	details + details {
		border-top: 1px solid var(--line);
	}
	summary {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
		cursor: pointer;
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary::before {
		content: '›';
		width: 12px;
		text-align: center;
		font: 400 1.25rem/1.5rem var(--disp);
		color: var(--acc2);
		transition: transform 0.25s;
	}
	details[open] > summary::before {
		transform: rotate(90deg);
	}
	details[open] > .ledger {
		padding-bottom: 18px;
	}
	.ledger {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	h3 {
		font: 500 1rem var(--body);
		color: var(--text2);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: 96px minmax(0, 1fr) auto minmax(44px, auto);
		align-items: center;
		gap: 4px 12px;
		min-height: 48px;
		border-top: 1px solid var(--line);
		font-size: 0.9375rem;
		color: var(--text2);
	}
	.date {
		font-size: 0.875rem;
		font-variant-numeric: tabular-nums;
		color: var(--sub);
	}
	.what {
		display: flex;
		flex-wrap: wrap;
		gap: 0 12px;
	}
	.what span {
		color: var(--sub);
	}
	b {
		font-weight: 500;
		color: var(--text);
	}
	.cost {
		font-variant-numeric: tabular-nums;
		color: var(--acc2);
	}
	.buy {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 300px)) auto;
		justify-content: start;
		align-items: end;
		gap: 12px 16px;
		padding-top: 6px;
	}
	.buy .hint {
		grid-column: 1 / -1;
	}
	.btn {
		white-space: nowrap;
	}
	.btn:disabled {
		opacity: 0.5;
		cursor: default;
	}
	@media (max-width: 760px) {
		.buy {
			grid-template-columns: 1fr;
		}
	}
	@media (max-width: 640px) {
		li {
			grid-template-columns: minmax(0, 1fr) auto minmax(44px, auto);
			padding-block: 6px;
		}
		.date {
			grid-column: 1 / -1;
		}
		.date:empty {
			display: none;
		}
	}
</style>
