<script lang="ts">
	import Remove from '#lib/registre/Remove.svelte';
	import { canShowBorders, dropSuggestion, suggestPlace, type Suggestion } from '#lib/supabase/journal.ts';
	import PinMap, { type Spot } from '#lib/ui/PinMap.svelte';
	import { Borders } from '#lib/ui/border.ts';
	import { BorderEditor } from '#lib/ui/border.svelte.ts';
	import BorderTools from '#lib/ui/BorderTools.svelte';
	import { say } from '#lib/ui/toasts.svelte.ts';
	import { moment } from './journal.ts';
	import type { Journal } from './live.svelte.ts';

	/** « Suggérer un lieu au MJ », et ce que sont devenues les suggestions du joueur. */
	interface Props {
		j: Journal;
		/** Pendant l'écriture : la suggestion peut être reliée à l'article. */
		onlink?: (id: string) => void;
		onclose: () => void;
	}
	let { j, onlink, onclose }: Props = $props();
	let name = $state('');
	let words = $state('');
	let spot = $state.raw<Spot | null>(null);
	/** Sa frontière, tracée à la main : l'ajuster est l'affaire du MJ. */
	let border = $state('');
	let editor = $state.raw<BorderEditor>();
	const borders = $derived(new Borders([{ id: 'idee', text: border }], new Map()));
	const areas = $derived(borders.has('idee') ? [{ id: 'idee', name: 'Ton idée', shape: borders.shape('idee'), color: 'var(--acc)', trait: borders.border('idee')!.trait, depth: 0 }] : []);
	const outlineIt = () => (editor = new BorderEditor({ text: border, onsave: (text) => (border = text ?? ''), plan: j.onImage, roads: () => 0, simple: true }));
	function unplace() {
		spot = null;
		border = '';
		editor = undefined;
	}
	// Un tracé fait sur l'autre carte n'a plus de sens sur celle-ci.
	$effect(() => {
		void j.onImage;
		return unplace;
	});
	let link = $state(true);
	let busy = $state(false);
	let error = $state('');
	const pins = $derived(j.pins());
	const STATUS: Record<Suggestion['status'], string> = { attente: 'En attente', revele: 'Révélé', refuse: 'Non retenue' };

	async function send() {
		if (busy || !name.trim()) return;
		busy = true;
		error = '';
		try {
			const id = await suggestPlace(j.table.id, { name: name.trim(), words: words.trim(), lat: spot?.lat ?? null, lng: spot?.lng ?? null, border: spot && border ? border : null });
			if (link) onlink?.(id);
			say('Suggestion envoyée au MJ.');
			onclose();
			await j.reload();
		} catch (e) {
			error = `Suggestion non envoyée : ${(e as Error).message}.`;
		}
		busy = false;
	}
	async function drop(id: string) {
		error = '';
		await dropSuggestion(id).then(j.reload, (e: Error) => (error = `Non retirée : ${e.message}.`));
	}
	const show = (d: HTMLDialogElement) => d.showModal();
</script>

<dialog aria-label="Suggérer un lieu au MJ" {@attach show} {onclose}>
	<form class="stack" onsubmit={(e) => { e.preventDefault(); void send(); }}>
		<h2>Suggérer un lieu au MJ</h2>
		<label class="field">Nom du lieu <input type="text" bind:value={name} maxlength="200" autocomplete="off" required /></label>
		<label class="field">Ce que tu en sais, si tu veux <textarea bind:value={words} maxlength="5000" rows="3"></textarea></label>
		<h3>Où est-ce, si tu le sais ?</h3>
		<PinMap look={j.mapStyle} label="Où est ce lieu ?" height="clamp(220px, 38vh, 340px)" {pins} {spot} {areas} {editor} spotName="Ton idée" onspot={(at) => (spot = at)} />
		<div class="row">
			<p class="sub">{editor ? 'Sa frontière est facultative. Seul le MJ la verra.' : `${spot ? 'Touche ailleurs pour déplacer le point.' : 'Touche la carte pour poser le point.'} Seul le MJ le verra.`}</p>
			{#if spot}<button type="button" class="btn quiet" onclick={unplace}>Retirer le point</button>{/if}
			{#if spot && !editor && canShowBorders()}<button type="button" class="btn quiet" onclick={outlineIt}>{border ? 'Retoucher sa frontière' : 'Tracer sa frontière'}</button>{/if}
		</div>
		{#if spot && editor}<BorderTools e={editor} center={() => [spot!.lat, spot!.lng]} ondone={() => (editor = undefined)} />{/if}
		{#if onlink}<label class="check"><input type="checkbox" bind:checked={link} />Relier mon article à ce lieu s’il est révélé</label>{/if}
		{#if error}<p role="alert">{error}</p>{/if}
		<div class="row">
			<button class="btn primary" disabled={busy || !name.trim()}>Envoyer au MJ</button>
			<button type="button" class="btn quiet" onclick={(e) => e.currentTarget.closest('dialog')?.close()}>Annuler</button>
		</div>
	</form>
	{#if j.suggestions.length}
		<section class="stack mine">
			<h3>Tes suggestions</h3>
			{#each j.suggestions as s (s.id)}
				<div class="line">
					<p>{s.name}<span class="sub">Envoyée le {moment(s.created_at)}</span></p>
					<span class={['chip', { good: s.status === 'revele' }]}>{STATUS[s.status]}</span>
					{#if s.status === 'attente'}<Remove label="Retirer" onremove={() => drop(s.id)} />{/if}
				</div>
			{/each}
		</section>
	{/if}
</dialog>

<style>
	dialog {
		width: min(560px, calc(100vw - 24px));
		max-width: none;
		max-height: calc(100dvh - 24px);
		margin: auto;
		padding: clamp(18px, 4vw, 28px);
		overflow-y: auto;
		border: 1px solid var(--line2);
		border-radius: 20px;
		background: var(--panel);
		color: var(--text);
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.6);
	}
	form {
		gap: 12px;
	}
	.mine {
		gap: 0;
		margin-top: 24px;
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		padding: 12px 0;
		border-top: 1px solid var(--line);
	}
	.mine h3 {
		margin-bottom: 8px;
	}
	.line p {
		flex: 1 1 200px;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.line .sub {
		display: block;
		font-size: 0.8125rem;
	}
</style>
