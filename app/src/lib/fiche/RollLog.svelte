<script lang="ts">
	import DiceFaces from './DiceFaces.svelte';
	import { momentumDelta, outcome, plural, poolText, signed, SPECIALS, thresholds, VERDICTS } from './dice.ts';
	import type { Roll } from '#lib/supabase/rolls.ts';
	import type { RollFeed } from './rolls.svelte.ts';

	/** Jets de la séance, le plus récent en haut ; chacun se déplie pour montrer ses dés. */
	interface Props {
		feed: RollFeed;
		/** Pour le MJ : appliquer le Momentum d'un jet, et supprimer un jet du fil. */
		removable?: boolean;
		/** Pseudo d'un joueur, pour dire au MJ à qui il a montré un jet. */
		nameOf?: (id: string) => string;
	}
	let { feed, removable = false, nameOf }: Props = $props();
	const AUDIENCE = { tous: '', mj: ' · pour le MJ', choix: ' · montré par le MJ' };
	const audience = (r: Roll) => (r.audience === 'choix' && nameOf ? ` · pour ${r.viewers.map(nameOf).join(', ')}` : AUDIENCE[r.audience]);
	let confirming = $state('');
	let error = $state('');
	function remove(id: string) {
		if (confirming !== id) return void (confirming = id);
		confirming = error = '';
		feed.remove(id).catch((e: Error) => (error = `Jet non supprimé : ${e.message}.`));
	}
	let applying = $state('');
	async function apply(r: Roll, delta: number) {
		applying = r.id;
		error = '';
		await feed.apply(r, delta).catch((e: Error) => (error = `Momentum non appliqué : ${e.message}.`));
		applying = '';
	}
	const plus = (n: number) => (n > 0 ? `+${n}` : signed(n));
	const hour = (at: string) => new Date(at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
</script>

{#if error}<p class="why" role="alert">{error}</p>{/if}
{#each feed.list as r (r.id)}
	{const o = $derived(outcome(r.dice, r.setup))}
	{const delta = $derived(removable ? momentumDelta(r) : 0)}
	<div class="one">
	<details class="roll">
		<summary>
			<span class="who">{r.character}{#if r.title}<em>{r.title}</em>{/if}<small>{poolText(r.label, r.setup)} · {hour(r.at)}{audience(r)}</small>{#if r.setup.specialtyName}<small>Spécialité « {r.setup.specialtyName} »</small>{/if}{#if r.setup.scale}<small class="scale">Exploit d’Échelle</small>{/if}</span>
			<b class={o.state}>{signed(o.total)}<small>{o.special ? SPECIALS[o.special][0] : VERDICTS[o.state]}</small></b>
		</summary>
		<DiceFaces dice={r.dice} threshold={r.setup.threshold} small />
		<p class="why">Difficulté {r.setup.difficulty}{r.setup.enhancements ? `, ${plural(r.setup.enhancements, 'Amélioration')}` : ''}{r.setup.complications ? `, ${plural(r.setup.complications, 'Complication')}` : ''}, {thresholds(r.setup.threshold, r.setup.again)}</p>
		{#if removable}
			<div class="remove">
				<button type="button" class={['btn', { primary: confirming === r.id }]} onclick={() => remove(r.id)}>{confirming === r.id ? 'Confirmer la suppression' : 'Supprimer ce jet'}</button>
				{#if confirming === r.id}<button type="button" class="btn" onclick={() => (confirming = '')}>Annuler</button>{/if}
			</div>
		{/if}
	</details>
	{#if delta && r.applied === false}
		<button type="button" class="btn apply" disabled={!!applying} title={o.gain && r.setup.momentum ? `${o.gain} gagnés, ${r.setup.momentum} dépensés` : undefined} onclick={() => apply(r, delta)}>Appliquer : {plus(delta)} Momentum</button>
	{:else if delta && r.applied}<p class="applied">{plus(delta)} Momentum ✓</p>{/if}
	</div>
{:else}
	<p class="why">{feed.unread ? 'Les jets de la table ne peuvent pas être lus pour l’instant.' : 'Aucun jet pour l’instant.'}</p>
{/each}

<style>
	p {
		margin: 0;
	}
	small {
		font-size: 0.8125rem;
		font-weight: 400;
	}
	summary {
		min-height: 44px;
		cursor: pointer;
	}
	.why {
		margin-top: 4px;
		font-size: 0.875rem;
		line-height: 1.45;
		color: var(--sub);
	}
	.remove {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 10px;
	}
	.success {
		--c: var(--good);
	}
	.failure,
	.critical {
		--c: var(--bad);
	}
	.roll > summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding-block: 8px;
		list-style: none;
	}
	.roll > summary::-webkit-details-marker {
		display: none;
	}
	.apply {
		margin-bottom: 12px;
		border-color: var(--acc);
		color: var(--acc2);
	}
	.applied {
		margin-bottom: 10px;
		font-size: 0.8125rem;
		color: var(--sub);
	}
	.one + .one {
		border-top: 1px solid var(--line);
	}
	.roll[open] {
		padding-bottom: 12px;
	}
	.who {
		min-width: 0;
		font-size: 0.9375rem;
		color: var(--text2);
	}
	.who em {
		display: block;
		margin-top: 2px;
		font: 400 1.0625rem var(--disp);
		color: var(--acc2);
		overflow-wrap: anywhere;
	}
	.who small {
		display: block;
		margin-top: 2px;
		color: var(--sub);
	}
	.who .scale {
		color: var(--acc2);
	}
	.roll b {
		display: grid;
		justify-items: end;
		flex-shrink: 0;
		font: 400 1.5rem/1.1 var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--c);
	}
	.roll b small {
		font-family: var(--body);
	}
</style>
