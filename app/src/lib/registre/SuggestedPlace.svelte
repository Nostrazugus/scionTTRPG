<script lang="ts">
	import { moment } from '#lib/journal/journal.ts';
	import type { Suggestion } from '#lib/supabase/journal.ts';
	import { Borders } from '#lib/ui/border.ts';
	import { onImage } from '#lib/ui/mapStyle.ts';
	import PinMap from '#lib/ui/PinMap.svelte';
	import { say } from '#lib/ui/toasts.svelte.ts';
	import type { Campaign } from './campaign.svelte.ts';

	/** Un lieu suggéré par un joueur : le MJ en fait un lieu du registre, ou non. */
	let { c, s }: { c: Campaign; s: Suggestion } = $props();
	const article = $derived(c.articles.find((a) => a.id === s.entry_id));
	/** La carte où le joueur a posé son point, même si la table en montre une autre depuis. */
	const look = $derived(c.mapStyle && { ...c.mapStyle, surImage: onImage(s) });
	const lost = $derived(onImage(s) && !!c.mapStyle && !c.mapStyle.image);
	const borders = $derived(new Borders([{ id: s.id, text: s.border ?? '' }], new Map()));
	const areas = $derived(borders.has(s.id) ? [{ id: s.id, name: s.name, shape: borders.shape(s.id), color: 'var(--acc)', trait: borders.border(s.id)!.trait, depth: 0 }] : []);
	let busy = $state(false);
	let asking = $state(false);
	let error = $state('');
	async function act(job: () => Promise<void>) {
		if (busy) return;
		busy = true;
		error = '';
		await job().catch((e: Error) => {
			error = `Non enregistré : ${e.message}.`;
			void c.readSuggestions();
		});
		busy = false;
	}
	const accept = (reveal: boolean) => act(async () => {
		await c.accept(s, reveal);
		if (!reveal) say('Ajouté à tes lieux. Les joueurs ne le voient pas encore.');
	});
	const refuse = () => act(async () => {
		await c.refuse(s);
		c.go('lieux');
	});
</script>

<section class="card">
	<h2 class="title">{s.name}</h2>
	<div class="row"><span class="chip gold">Suggestion</span><span class="sub">de {c.nameOf(s.author_id)}, le {moment(s.created_at)}{#if article}, pour « {article.title || 'un article sans titre'} »{/if}</span></div>
	{#if s.words}<p class="prose">{s.words}</p>{/if}
	{#if lost}<p class="sub">Placé sur une carte que tu as supprimée depuis.</p>
	{:else if s.lat !== null}<PinMap {look} label="Place suggérée" {areas} selected={s.id} pins={[{ id: s.id, name: `Idée de ${c.nameOf(s.author_id)}`, at: { lat: s.lat, lng: s.lng! } }]} />
	{:else}<p class="sub">Sans place sur la carte.</p>{/if}
	{#if !c.archived}
		{#if asking}
			<div class="row"><button type="button" class="btn danger" disabled={busy} onclick={refuse}>Confirmer : ne pas retenir</button><button type="button" class="btn quiet" onclick={() => (asking = false)}>Garder</button><span class="sub">{c.nameOf(s.author_id)} verra « non retenue ».</span></div>
		{:else}
			<div class="row">
				<button type="button" class="btn" disabled={busy} onclick={() => accept(false)}>Ajouter à mes lieux</button>
				<button type="button" class="btn" disabled={busy} onclick={() => accept(true)}>Ajouter et révéler…</button>
				<button type="button" class="btn quiet" disabled={busy} onclick={() => (asking = true)}>Ne pas retenir</button>
			</div>
		{/if}
		<p class="sub">Ajouté, le lieu reprend ce texte{areas.length ? ', cette place et cette frontière' : ' et cette place'} : tu peux tout corriger. Les joueurs ne le voient qu’une fois révélé, et {c.nameOf(s.author_id)} lit « en attente » jusque-là.</p>
	{/if}
	{#if error}<p role="alert">{error}</p>{/if}
</section>

<style>
	.prose {
		white-space: pre-line;
	}
</style>
