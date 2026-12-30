<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Choice from './Choice.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import { blocs } from './folds.svelte.ts';
	import RemoveButton from './RemoveButton.svelte';
	import { buy, complete, explain, form, natureLabel, offers, OTHER, type Form } from './purchases.ts';
	import { gain, refund, refundAnswers, removeGain, undetailed, undetailedGains, xpLeft } from './xp.ts';

	/** Gains et dépenses d'XP, chacun repliable, et de quoi en ajouter. */
	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
	}
	let { editor, lists }: Props = $props();
	const d = $derived(editor.data);

	const list = $derived(offers(d, lists));
	const blank = { nature: '', first: '', second: '', text: '', pourquoi: '' };
	const pick = $state({ ...blank });
	/** Coût saisi : dépense « Autre », ou XP déjà dépensée à détailler. */
	let typed = $state<number | null>(null);
	/** Le formulaire détaille de l'XP déjà dépensée, sans rien acheter. */
	let detailing = $state(false);
	const price = $derived(list.find((p) => p.nature === pick.nature));
	const left = $derived(xpLeft(d));
	const rest = $derived(undetailed(d));
	const free = $derived(detailing || pick.nature === OTHER);
	const cost = $derived(free ? Math.floor(typed ?? 0) : (price?.cost ?? 0));
	const asked = $derived<Form>(detailing ? { text: { label: 'Quoi ?', placeholder: 'Ce que tu avais acheté', required: false } } : form(d, lists, pick.nature, pick.first));
	const ready = $derived(!!pick.nature && (detailing ? cost >= 1 && cost <= rest : cost >= 0 && cost <= left && (!free || typed !== null)) && complete(asked, { ...pick, cost }));

	function choose(nature: string) {
		Object.assign(pick, { ...blank, nature, pourquoi: pick.pourquoi });
		const known = list.find((p) => p.nature === nature)?.cost;
		typed = detailing && known ? Math.min(known, rest) : null;
	}
	function mode(on: boolean) {
		detailing = on;
		Object.assign(pick, blank);
		typed = null;
	}
	function confirm() {
		if (!ready) return;
		if (detailing) {
			explain(d, { ...pick, cost });
			editor.notice = `${cost} XP détaillés, ton total n’a pas changé.`;
			mode(undetailed(d) > 0);
		} else {
			editor.notice = buy(d, { ...pick, cost });
			mode(false);
		}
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
		<button type="button" class="btn" disabled={!((gained ?? 0) >= 1)} onclick={earn}>Ajouter au total</button>
	</div>
{/snippet}

{#snippet expenses()}
	{#if d.xpDepenses.length || rest}
		<ul>
			{#each d.xpDepenses as x (x.id)}
				<li>
					<span class="date">{day(x.date)}</span>
					<span class="what"><b>{x.nature}</b>{#if x.detail}<span>{x.detail}</span>{/if}{#if x.pourquoi}<em>{x.pourquoi}</em>{/if}</span>
					<span class="cost">{x.cout} XP</span>
					<RemoveButton said={x.nature} what="{x.nature} et reprendre {x.cout} XP" onremove={() => refund(d, x)} answers={() => refundAnswers(d, x)} />
				</li>
			{/each}
			{#if rest}
				<li><span class="date"></span><span class="what"><span>Déjà dépensés, sans détail</span></span><span class="cost">{rest} XP</span>
					{#if !detailing}<button type="button" class="btn detail edit-only" onclick={() => mode(true)}>Détailler</button>{/if}</li>
			{/if}
		</ul>
	{:else}
		<p class="hint">Aucune dépense pour l’instant.</p>
	{/if}

	<div class="buy edit-only">
		<div class="field">
			{detailing ? 'Dépense déjà payée' : 'Nouvelle dépense'}
			<Choice label={detailing ? 'Dépense déjà payée' : 'Nouvelle dépense'} value={pick.nature} accent onpick={choose}
				options={[...list.map((p) => ({ value: p.nature, label: `${natureLabel(p.nature)} — ${p.cost} XP` })), { value: OTHER, label: `${OTHER} — coût libre` }]}
				placeholder={detailing ? '— À quoi a-t-elle servi ? —' : '— Améliorer quoi ? —'} />
		</div>
		{#if pick.nature}
			{#if asked.first}
				<div class="field">
					{asked.first.label}
					{#if asked.first.options.length}
						<Choice label={asked.first.label} value={pick.first} options={asked.first.options} onpick={(v) => { pick.first = v; pick.second = ''; }} />
					{:else}<span class="hint">{asked.first.empty}</span>{/if}
				</div>
			{/if}
			{#if asked.second}<div class="field">{asked.second.label} <Choice label={asked.second.label} value={pick.second} options={asked.second.options} onpick={(v) => (pick.second = v)} /></div>{/if}
			{#if asked.text}<label class="field">{asked.text.label} <input type="text" bind:value={pick.text} placeholder={asked.text.placeholder} /></label>{/if}
			{#if free}<label class="field">Coût en XP <input type="number" min={detailing ? 1 : 0} max={detailing ? rest : left} inputmode="numeric" bind:value={typed} placeholder="0" /></label>{/if}
			<label class="field">Pourquoi ? <input type="text" bind:value={pick.pourquoi} placeholder="Entraînement, séance, leçon… (facultatif)" /></label>
		{/if}
		{#if pick.nature || detailing}
			<div class="go">
				{#if pick.nature}<button type="button" class="btn primary" disabled={!ready} onclick={confirm}>{detailing ? 'Ajouter ce détail' : `Dépenser ${cost} XP`}</button>{/if}
				{#if detailing}<button type="button" class="btn" onclick={() => mode(false)}>Terminer</button>{/if}
			</div>
			<p class="hint">
				{#if detailing}{rest} XP déjà dépensés restent à détailler. Ni ton total ni ta fiche ne changent.
				{:else}{price ? `${price.text}. ` : ''}{left >= cost ? `Il te restera ${left - cost} XP.` : `Il te manque ${cost - left} XP.`}{/if}
			</p>
		{/if}
	</div>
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
	em {
		flex-basis: 100%;
		font-size: 0.875rem;
		color: var(--sub);
	}
	.go {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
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
		li :global(.ask) {
			grid-column: 1 / -1;
		}
		.date:empty {
			display: none;
		}
	}
</style>
