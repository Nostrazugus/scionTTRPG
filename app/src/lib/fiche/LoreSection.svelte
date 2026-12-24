<script lang="ts">
	import Bloc, { type Fact } from './Bloc.svelte';
	import Choice from './Choice.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import Levels from './Levels.svelte';
	import { LIENS_DESTIN } from './privileges.ts';
	import RemoveButton from './RemoveButton.svelte';
	import { newContact, type Contact } from './sheet.ts';

	let { editor }: { editor: SheetEditor } = $props();
	const d = $derived(editor.data);

	const LINKS = [
		{ title: 'Lien', type: 'lienType', level: 'lienNiveau', options: ['Camaraderie', 'Amitié', 'Amant', 'Rival'] },
		{ title: 'Lien du Destin', type: 'lienDestin', level: 'lienDestinNiveau', options: LIENS_DESTIN }
	] as const;
	const LINK_HELP = 'Invoquer le Lien octroie une Amélioration égale à la valeur du Lien. Les Succès supplémentaires peuvent être utilisés pour augmenter le Lien.';
	/** Vide, réussi, échoué, puis vide, comme les Actes en cours. */
	const NEXT: Record<string, string> = { '': 'Réussi', Réussi: 'Échoué', Échoué: '' };
	const COLORS: Record<string, string> = { Réussi: 'var(--good)', Échoué: 'var(--bad)' };

	const contactResume = (c: Contact): Fact[][] => [
		LINKS.flatMap((l) => (c[l.type] || c[l.level] ? [{ label: l.title, value: [c[l.type], c[l.level] || ''].filter(Boolean).join(' ') }] : [])),
		c.rencontre ? [{ label: 'Rencontre', value: c.rencontre }] : []
	];
	const excerpt = (text: string) => (text.length > 160 ? `${text.slice(0, 160).trimEnd()}…` : text);
</script>

<div class="head">
	<h2 class="group">Contacts</h2>
	<details class="help">
		<summary aria-label="Aide : Contacts"><span aria-hidden="true">?</span></summary>
		<p class="hint">{LINK_HELP}</p>
	</details>
</div>
{#each d.contacts as c, i (c)}
	{#snippet head()}
		<input class="plain name" type="text" bind:value={c.nom} placeholder="Nom du Contact" aria-label="Nom, Contact {i + 1}" />
		<RemoveButton what={c.nom || 'ce Contact'} onremove={() => d.contacts.splice(i, 1)} />
	{/snippet}
	<Bloc id="contact-{c.nom || i}" title={c.nom || 'Nouveau Contact'} {head} resume={contactResume(c)}>
		<div class="links">
			{#each LINKS as l (l.type)}
				<div class="field">
					{l.title}
					<div class="link">
						<div class="pick"><Choice label={l.title} value={c[l.type]} options={l.options.map((value) => ({ value }))} onpick={(v) => (c[l.type] = v)} /></div>
						<Levels label="Niveau, {l.title}" value={c[l.level]} onpick={(n) => (c[l.level] = n)} />
					</div>
				</div>
			{/each}
		</div>
		<label class="field">Rencontre <input type="text" bind:value={c.rencontre} placeholder="Où et quand vous êtes-vous rencontrés ?" /></label>
	</Bloc>
{:else}
	<section class="card"><p class="hint">Aucun Contact pour l’instant.</p></section>
{/each}
<button type="button" class="btn edit-only" onclick={() => d.contacts.push(newContact())}>Ajouter un Contact</button>

<Bloc
	id="actes-passes" title="Actes Passés" empty="Aucun Acte Passé"
	help="La case passe de vide à réussi (vert), puis à échoué (rouge). Le nombre est ton niveau de Légende au moment de l’Acte."
	resume={d.actesPasses.filter((a) => a.nom).map((a) => [{ state: a.statut ? { text: a.statut.toLowerCase(), color: COLORS[a.statut] } : undefined, value: a.nom }, ...(a.legende === '' ? [] : [{ label: 'Légende', value: a.legende }])])}
>
	{#each d.actesPasses as a, i (a)}
		<div class="deed">
			<button type="button" class={['tick', { on: a.statut, won: a.statut === 'Réussi', lost: a.statut === 'Échoué' }]} aria-label="{a.nom || 'Acte'} : {a.statut || 'sans issue'}" title={a.statut || 'Sans issue'} onclick={() => (a.statut = NEXT[a.statut] ?? '')}></button>
			<input class="plain" type="text" bind:value={a.nom} placeholder="Nom de l’Acte" aria-label="Acte Passé {i + 1}" />
			<label class="legend">Légende <input class="plain" type="number" min="0" inputmode="numeric" value={a.legende} oninput={(e) => (a.legende = e.currentTarget.value === '' ? '' : parseInt(e.currentTarget.value, 10) || 0)} /></label>
			<RemoveButton what={a.nom || 'cet Acte'} onremove={() => d.actesPasses.splice(i, 1)} />
		</div>
	{:else}
		<p class="hint">Aucun Acte Passé.</p>
	{/each}
	<button type="button" class="btn edit-only" onclick={() => d.actesPasses.push({ nom: '', statut: '', legende: '' })}>Ajouter un Acte Passé</button>
</Bloc>

<h2 class="group">Notes</h2>
{#each d.notesBlocs as n, i (n)}
	{#snippet head()}
		<input class="plain name" type="text" bind:value={n.titre} placeholder="Titre de la note" aria-label="Titre, note {i + 1}" />
		<RemoveButton what={n.titre || 'cette note'} onremove={() => d.notesBlocs.splice(i, 1)} />
	{/snippet}
	<Bloc id="note-{n.titre || i}" title={n.titre || 'Nouvelle note'} {head} empty="Note vide" resume={n.texte ? [[{ value: excerpt(n.texte) }]] : []}>
		<textarea class="plain note" bind:value={n.texte} aria-label="Texte, {n.titre || `note ${i + 1}`}"></textarea>
	</Bloc>
{:else}
	<section class="card"><p class="hint">Aucune note pour l’instant.</p></section>
{/each}
<button type="button" class="btn edit-only" onclick={() => d.notesBlocs.push({ titre: '', texte: '' })}>Ajouter une note</button>

<style>
	.group {
		margin: 12px 0 -4px;
		font: 500 0.875rem var(--body);
		color: var(--sub);
	}
	.head {
		display: flex;
		align-items: flex-start;
		gap: 2px;
		margin-top: 12px;
	}
	.head .group {
		margin: 0;
		line-height: 2.75rem;
	}
	.head p {
		margin: 0 0 8px;
	}
	.help {
		flex: 1;
	}
	.help summary {
		width: 44px;
		height: 44px;
		padding-left: 8px;
		display: grid;
		place-items: center start;
		cursor: pointer;
		list-style: none;
	}
	.help summary::-webkit-details-marker {
		display: none;
	}
	.help span {
		width: 24px;
		height: 24px;
		border-radius: 50%;
		border: 1px solid var(--line2);
		display: grid;
		place-items: center;
		font-size: 0.875rem;
		color: var(--sub);
	}
	.help[open] span,
	.help summary:hover span {
		border-color: var(--acc);
		color: var(--acc2);
	}
	.name {
		flex: 1 1 200px;
		width: auto;
		min-width: 0;
		font: 400 1.25rem var(--disp);
		color: var(--acc2);
	}
	.links {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr));
		gap: 14px 32px;
	}
	.link {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 16px;
	}
	.pick {
		flex: 1 1 180px;
		min-width: 0;
	}
	.deed {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
	}
	.deed > .plain {
		flex: 1 1 180px;
		width: auto;
		min-width: 0;
	}
	.legend {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 0.875rem;
		color: var(--sub);
	}
	.legend input {
		width: 72px;
	}
	.note {
		width: 100%;
		min-height: 160px;
		padding: 12px 14px;
		line-height: 1.55;
		box-sizing: border-box;
	}
	.btn {
		align-self: flex-start;
	}
</style>
