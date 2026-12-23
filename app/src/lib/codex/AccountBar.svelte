<script lang="ts">
	import { characterName } from '#lib/fiche/types.ts';
	import { listMembers, type Member } from '#lib/supabase/tables.ts';
	import { relativeTime } from '#lib/time.ts';
	import { account, KIND_LABELS } from './account.svelte.ts';
	import type { Codex, Entry } from './catalog.ts';
	import type { SearchOptions } from './search.ts';
	import { TOGGLES } from './SearchBar.svelte';

	interface Props {
		codex: Codex;
		/** Entrée ouverte : cible d'un rattachement. */
		entry?: Entry;
		onlyFavorites: boolean;
		onlyMine: boolean;
		/** Réglages de la recherche, dépliés par « Options » sur téléphone. */
		options: SearchOptions;
	}
	let { codex, entry, onlyFavorites = $bindable(), onlyMine = $bindable(), options = $bindable() }: Props = $props();

	let tuning = $state(false);
	const tuned = $derived(TOGGLES.some((t) => options[t.key]));
	let panel = $state<'' | 'recent' | 'reports' | 'lost'>('');
	let error = $state('');
	let members: Member[] = $state.raw([]);
	const lost = $derived(account.lost(codex));
	const recent = $derived(account.recent.filter((r) => codex.entries.has(r.id)));
	const favorites = $derived(Object.keys(account.rows.codex_favorites).length);

	const open = (p: typeof panel) => {
		error = '';
		panel = panel === p ? '' : p;
		if (panel === 'reports') listMembers(account.tableId).then((m) => (members = m), () => {});
	};
	const authorOf = (id: string) => members.find((m) => m.user_id === id)?.display_name ?? 'Un joueur';

	async function run(fn: () => Promise<void>) {
		error = '';
		try {
			await fn();
		} catch (e) {
			error = (e as Error).message;
		}
	}
</script>

{#snippet who()}
	<select aria-label="Personnage" value={account.characterId} onchange={(e) => account.setCharacter(e.currentTarget.value)}>
		{#each account.characters as c (c.id)}<option value={c.id}>{characterName(c)}</option>{/each}
	</select>
{/snippet}

	<div class={['bar', { bare: !account.userId && !recent.length }]} role="group" aria-label="Mon Codex">
		{#if account.characters.length}
			<span class="wide">{@render who()}</span>
			<button type="button" class={{ on: onlyMine }} aria-pressed={onlyMine} onclick={() => (onlyMine = !onlyMine)}>Mon personnage</button>
		{/if}
		{#if account.userId && account.installed}
			<button type="button" class={{ on: onlyFavorites }} aria-pressed={onlyFavorites} onclick={() => (onlyFavorites = !onlyFavorites)}>★ <span class="wide">Mes favoris</span><span class="phone">Favoris</span>{favorites ? ` (${favorites})` : ''}</button>
		{/if}
		<button type="button" class={['phone', { on: tuning || tuned }]} aria-expanded={tuning} onclick={() => (tuning = !tuning)}>Options</button>
		{#if recent.length}
			<button type="button" class={{ on: panel === 'recent' }} aria-expanded={panel === 'recent'} onclick={() => open('recent')}>Récents</button>
		{/if}
		{#if account.isMj && account.installed}
			<button type="button" class={{ on: panel === 'reports' }} aria-expanded={panel === 'reports'} onclick={() => open('reports')}>À corriger{account.reports.length ? ` (${account.reports.length})` : ''}</button>
		{/if}
		{#if lost.length}
			<button type="button" class={{ on: panel === 'lost' }} aria-expanded={panel === 'lost'} onclick={() => open('lost')}>À rattacher ({lost.length})</button>
		{/if}
		{#if account.tables.length && account.installed && !account.table}
			<label class="table">
				<span class="sr">Table</span>
				<select value={account.tableId} onchange={(e) => account.setTable(e.currentTarget.value)}>
					<option value="">Aucune table</option>
					{#each account.tables as t (t.id)}<option value={t.id}>Table : {t.name}{t.created_by === account.userId ? ' (MJ)' : ''}</option>{/each}
				</select>
			</label>
		{/if}
	</div>
	{#if tuning}
		<section class="panel surface phone" aria-label="Options de recherche">
			{#each TOGGLES as t (t.key)}
				<label class="check"><input type="checkbox" checked={options[t.key]} onchange={(e) => (options = { ...options, [t.key]: e.currentTarget.checked })} /> {t.label}</label>
			{/each}
			{#if account.characters.length}<label class="check">Personnage {@render who()}</label>{/if}
		</section>
	{/if}
	{#if account.error}<p class="error">{account.error}</p>{/if}

	{#if panel}
		<section class="panel surface">
			{#if panel === 'recent'}
				<h2>Dernières entrées consultées</h2>
				<p class="chips">{#each recent as r (r.id)}<a href="#{r.id}">{r.name}</a>{/each}</p>
			{:else if panel === 'reports'}
				<h2>À corriger dans le Sheet</h2>
				<ul>
					{#each account.reports as r (r.id)}
						<li>
							<div><a href="#{r.entry}">{r.entry_name}</a> <small>{authorOf(r.author_id)}, {relativeTime(r.created_at)}</small><p>{r.body}</p></div>
							<button type="button" onclick={() => run(() => account.fixed(r))}>Corrigé</button>
						</li>
					{:else}
						<li>Rien à corriger pour l’instant.</li>
					{/each}
				</ul>
			{:else}
				<h2>Éléments à rattacher</h2>
				<p>Leur entrée a changé de nom dans le Sheet. Ouvre la bonne entrée, puis rattache-les.</p>
				<ul>
					{#each lost as { kind, row } (kind + row.entry)}
						<li>
							<div>{KIND_LABELS[kind]} : <b>{row.entry_name}</b>{#if row.body}<p>{row.body}</p>{/if}</div>
							{#if entry}<button type="button" onclick={() => run(() => account.reattach(kind, row, entry))}>Rattacher à « {entry.name} »</button>{/if}
							<button type="button" onclick={() => run(() => account.forget(kind, row))}>Supprimer</button>
						</li>
					{/each}
				</ul>
			{/if}
			{#if error}<p class="error" role="alert">{error}</p>{/if}
		</section>
	{/if}

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.table {
		margin-left: auto;
	}
	select,
	button {
		min-height: 44px;
		max-width: 260px;
		padding: 0 14px;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: var(--panel);
		color: var(--sub);
		font: inherit;
		font-size: 0.875rem;
		cursor: pointer;
	}
	button:hover {
		color: var(--text);
	}
	button.on {
		border-color: var(--acc);
		color: var(--acc2);
	}
	.panel {
		padding: 18px 22px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	h2 {
		font-size: 1.375rem;
		color: var(--acc2);
	}
	p {
		margin: 0;
		color: var(--sub);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.chips a {
		display: inline-flex;
		align-items: center;
		min-height: 40px;
		padding: 0 14px;
		border: 1px solid var(--line2);
		border-radius: 999px;
		color: var(--text);
		font-size: 0.875rem;
		text-decoration: none;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		padding: 10px 0;
		border-top: 1px solid var(--line);
	}
	li div {
		flex: 1 1 240px;
		overflow-wrap: anywhere;
	}
	li a {
		color: var(--acc2);
	}
	li p {
		white-space: pre-line;
		color: var(--text2);
	}
	small {
		color: var(--muted);
	}
	.error {
		color: var(--acc2);
		font-size: 0.875rem;
	}
	.phone,
	.bare {
		display: none;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 40px;
		font-size: 0.9375rem;
		color: var(--text2);
	}
	.check input {
		width: 22px;
		height: 22px;
		flex-shrink: 0;
		margin: 0;
		accent-color: var(--acc);
	}
	/* Une seule ligne, qui glisse de côté. */
	@media (max-width: 860px) {
		.bar {
			display: flex;
			flex-wrap: nowrap;
			overflow-x: auto;
			scrollbar-width: none;
		}
		.bar > * {
			flex-shrink: 0;
		}
		.wide {
			display: none;
		}
		button.phone {
			display: block;
		}
		span.phone {
			display: inline;
		}
		section.phone {
			display: flex;
			gap: 4px;
		}
		.bar button {
			border-radius: 12px;
		}
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
</style>
