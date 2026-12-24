<script lang="ts">
	interface Props {
		label: string;
		value: string;
		/** Sans droit d'écriture, le texte s'affiche seulement. */
		editable: boolean;
		/** Bouton affiché tant que le texte est vide. */
		add: string;
		max: number;
		onsave: (text: string) => Promise<void>;
		/** Message à envoyer plutôt que texte à garder : le champ se vide ensuite. */
		sent?: string;
	}
	let { label, value, editable, add, max, onsave, sent = '' }: Props = $props();
	const uid = $props.id();

	let editing = $state(false);
	let draft = $state('');
	let busy = $state(false);
	let message = $state('');

	function edit() {
		draft = value;
		message = '';
		editing = true;
	}
	async function save(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		message = '';
		try {
			await onsave(draft);
			editing = false;
			message = sent;
		} catch (err) {
			message = `Non enregistré : ${(err as Error).message}.`;
		}
		busy = false;
	}
</script>

{#if editing}
	<form onsubmit={save}>
		<label for={uid}>{label}</label>
		<!-- svelte-ignore a11y_autofocus : le champ vient d'être demandé -->
		<textarea id={uid} bind:value={draft} rows="4" maxlength={max} autofocus></textarea>
		<div class="row">
			<button class="btn" disabled={busy || (!!sent && !draft.trim())}>{sent ? 'Envoyer' : 'Enregistrer'}</button>
			<button type="button" class="btn" disabled={busy} onclick={() => ((editing = false), (message = ''))}>Annuler</button>
		</div>
	</form>
{:else if value}
	<section>
		<h3>{label}</h3>
		<p>{value}</p>
		{#if editable}<button type="button" class="link" onclick={edit}>Modifier</button>{/if}
	</section>
{:else if editable}
	<button type="button" class="link" onclick={edit}>{add}</button>
{/if}
{#if message}<p class="message" role="status">{message}</p>{/if}

<style>
	section,
	form {
		flex: 1 1 100%;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 14px 18px;
		border-radius: 14px;
		background: var(--chip);
	}
	h3,
	label {
		margin: 0;
		font: 600 0.8125rem/1.4 var(--body);
		color: var(--acc);
	}
	p {
		margin: 0;
		white-space: pre-line;
		line-height: 1.6;
		color: var(--text2);
	}
	textarea {
		width: 100%;
		padding: 10px 12px;
		border: 1px solid var(--line2);
		border-radius: 10px;
		background: var(--panel);
		color: var(--text);
		font: inherit;
		font-size: 1rem;
		line-height: 1.5;
		resize: vertical;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.link {
		align-self: flex-start;
		min-height: 44px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--acc2);
		font-size: 0.875rem;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.message {
		flex: 1 1 100%;
		color: var(--acc2);
		font-size: 0.875rem;
	}
</style>
