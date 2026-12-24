<script lang="ts">
	import type { Entry } from './catalog.ts';
	import { account } from './account.svelte.ts';
	import EntryText from './EntryText.svelte';

	/** Sous une entrée : règle maison, note, masquage par le MJ et signalement. */
	let { entry }: { entry: Entry } = $props();

	let error = $state('');
	const hidden = $derived(account.has('codex_hidden', entry.id));
	const rule = $derived(account.rows.codex_house_rules[entry.id]?.body ?? '');
	async function hide() {
		error = '';
		try {
			await account.toggle('codex_hidden', entry);
		} catch (e) {
			error = `Non modifié : ${(e as Error).message}.`;
		}
	}
</script>

{#if account.userId && account.installed}
	<div class="own">
		{#if account.table && (rule || account.isMj)}
			<EntryText
				label="Règle maison · {account.table.name}"
				value={rule}
				editable={account.isMj}
				add="Ajouter une règle maison"
				max={10000}
				onsave={(t) => account.write('codex_house_rules', entry, t)}
			/>
		{/if}
		<EntryText
			label="Ma note (visible par moi seul)"
			value={account.rows.codex_notes[entry.id]?.body ?? ''}
			editable
			add="Ajouter une note"
			max={10000}
			onsave={(t) => account.write('codex_notes', entry, t)}
		/>
		{#if account.isMj}
			<button type="button" class="link" onclick={hide}>{hidden ? 'Remontrer aux joueurs' : 'Masquer pour ma table'}</button>
		{/if}
		{#if account.table && !account.isMj}
			<EntryText label="Erreur de texte ou de traduction, envoyée au MJ de {account.table.name}" value="" editable add="Signaler une erreur" max={2000} sent="Merci, ton MJ a reçu la remarque." onsave={(t) => account.report(entry, t)} />
		{:else if account.isMj}
			<EntryText label="À corriger dans le Sheet" value="" editable add="Noter une erreur à corriger" max={2000} sent="Ajouté à ta liste « À corriger »." onsave={async (t) => { await account.report(entry, t); await account.refreshReports(); }} />
		{/if}
		{#if error}<p role="alert">{error}</p>{/if}
	</div>
{/if}

<style>
	.own {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 20px;
	}
	.link {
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
	p {
		flex: 1 1 100%;
		margin: 0;
		color: var(--acc2);
		font-size: 0.875rem;
	}
</style>
