<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { AutoSaver } from '#lib/autosave.svelte.ts';
	import type { Side } from '#lib/merge.ts';
	import SavePill from '#lib/ui/SavePill.svelte';

	/** En bas de l'écran, toujours visible : état de l'enregistrement, messages et conflit à trancher. */
	interface Props {
		editor: AutoSaver<object, object>;
		/** « Cette fiche », « Ce registre ». */
		what?: string;
		/** État de l'enregistrement ; sans lui, il est montré ailleurs sur la page. */
		pill?: boolean;
		/** Message à la place des autres, en dehors des problèmes d'enregistrement. */
		message?: Snippet | false;
	}
	let { editor, what = 'Cette fiche', pill = true, message = false }: Props = $props();

	/** Conflit : les champs pris ailleurs. Au départ, ce qui est à l'écran. */
	let sides = $state<Record<string, Side>>({});

	/** « Enregistré » s'efface après 2 secondes ; un problème, lui, reste. */
	let shown = $state(false);
	$effect(() => {
		if (editor.status !== 'saved') return void (shown = true);
		const t = setTimeout(() => (shown = false), 2000);
		return () => clearTimeout(t);
	});
	$effect(() => {
		if (!editor.notice) return;
		const t = setTimeout(() => (editor.notice = ''), 7000);
		return () => clearTimeout(t);
	});
</script>

<div class="dock">
	{#if editor.status === 'conflict' && editor.choices.length}
		{const many = $derived(editor.choices.length > 1)}
		<div class="message" role="alertdialog" aria-label="{what} a changé ailleurs : {many ? 'des champs' : 'un champ'} à choisir">
			<p><b>{what} a aussi changé ailleurs.</b> Tout a été réuni, sauf {many ? `ces ${editor.choices.length} champs, changés` : 'ce champ, changé'} des deux côtés. Que garder ?</p>
			<div class="choices">
				{#each editor.choices as c (c.key)}
					<fieldset>
						<legend>{c.what}</legend>
						{#each ['mine', 'theirs'] as const as side (side)}
							<label><input type="radio" name="choix-{c.key}" checked={(sides[c.key] ?? 'mine') === side} onchange={() => (sides[c.key] = side)} /><span><small>{side === 'mine' ? 'À l’écran' : 'Ailleurs'}</small>{c[side]}</span></label>
						{/each}
					</fieldset>
				{/each}
			</div>
			<div class="actions"><button type="button" class="btn primary" onclick={() => { const picked = $state.snapshot(sides); sides = {}; void editor.settleChoices(picked); }}>Garder {many ? 'ces choix' : 'ce choix'}</button></div>
		</div>
	{:else if editor.status === 'conflict'}
		<div class="message" role="alertdialog" aria-label="{what} a changé ailleurs">
			<p><b>{what} a changé ailleurs</b> (autre onglet, autre appareil ou ancien site) en même temps que tes modifications. Quelle version garder ?</p>
			<div class="actions">
				<button type="button" class="btn" onclick={() => editor.takeTheirs()}>Reprendre l’autre version</button>
				<button type="button" class="btn primary" onclick={() => editor.keepMine()}>Garder ce que j’ai à l’écran</button>
			</div>
		</div>
	{:else if editor.status === 'error'}
		<div class="message" role="alert">
			<p><b>Non enregistré :</b> {editor.error} Tes modifications restent gardées dans ce navigateur.</p>
			<div class="actions"><button type="button" class="btn" onclick={() => editor.save()}>Réessayer</button></div>
		</div>
	{:else if message}
		<div class="message" role="status">{@render message()}</div>
	{:else if editor.notice}
		<div class="message" role="status"><p>{editor.notice}</p></div>
	{/if}
	{#if pill && editor.editable && shown}
		<SavePill status={editor.status} />
	{/if}
</div>

<style>
	.dock {
		position: fixed;
		right: max(16px, env(safe-area-inset-right));
		bottom: calc(max(16px, env(safe-area-inset-bottom)) + var(--nav-h));
		left: 16px;
		z-index: 20;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 10px;
		pointer-events: none;
	}
	.message {
		pointer-events: auto;
		margin: 0;
		background: var(--chip);
		border: 1px solid var(--line2);
		box-shadow: 0 8px 28px rgb(0 0 0 / 0.28);
		max-width: 460px;
		padding: 16px 18px;
		border-radius: 16px;
		display: flex;
		flex-direction: column;
		gap: 12px;
		animation: rise 0.45s var(--ease-out);
	}
	.message :global(p) {
		margin: 0;
		font-size: 0.9375rem;
		line-height: 1.5;
		color: var(--text);
	}
	.choices {
		display: flex;
		flex-direction: column;
		gap: 14px;
		max-height: min(46dvh, 420px);
		overflow-y: auto;
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0 8px;
	}
	legend {
		margin-bottom: 6px;
		padding: 0;
		font-size: 0.875rem;
		color: var(--sub);
	}
	label {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		min-height: 44px;
		padding: 8px 12px;
		border: 1px solid var(--line2);
		border-radius: 12px;
		cursor: pointer;
	}
	label:has(:checked) {
		border-color: var(--acc);
	}
	input {
		flex-shrink: 0;
		width: 18px;
		height: 18px;
		margin: 2px 0 0;
		accent-color: var(--acc);
	}
	label span {
		min-width: 0;
		max-height: 7.5em;
		overflow: auto;
		font-size: 0.9375rem;
		line-height: 1.4;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	small {
		display: block;
		font-size: 0.75rem;
		color: var(--sub);
	}
	.message :global(b) {
		font-weight: 600;
	}
	.message :global(.actions) {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	/* Au-dessus du bouton rond des dés. */
	@media (max-width: 760px) {
		.dock {
			bottom: calc(max(16px, env(safe-area-inset-bottom)) + 72px + var(--nav-h));
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(16px);
		}
	}
</style>
