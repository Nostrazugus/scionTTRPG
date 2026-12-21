<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import { getTableByCode, listMembers, listTableCharacters, type TableRow } from '#lib/supabase/tables.ts';
	import { characterName, parentage, RANG_LABELS, type CharacterRow } from '#lib/fiche/types.ts';
	import ThemePicker from '#lib/ui/ThemePicker.svelte';
	import UserMenu from '#lib/ui/UserMenu.svelte';

	let table = $state<TableRow | null>(null);
	let members: string[] = $state([]);
	let characters: CharacterRow[] = $state([]);
	let status = $state<'loading' | 'ready' | 'missing' | 'error'>('loading');
	let error = $state('');

	const code = $derived(page.url.searchParams.get('code') ?? '');
	const isMj = $derived(!!table && table.created_by === auth.user?.id);
	// Les pages pas encore migrées restent celles du site actuel, un niveau au-dessus de /v2/.
	const oldSite = $derived(new URL('../', new URL(resolve('/'), page.url.href)).href);

	$effect(() => {
		if (!auth.user) return;
		if (!code) {
			status = 'missing';
			return;
		}
		status = 'loading';
		(async () => {
			const t = await getTableByCode(code);
			if (!t) {
				status = 'missing';
				return;
			}
			table = t;
			[members, characters] = await Promise.all([listMembers(t.id), listTableCharacters(t.id)]);
			status = 'ready';
		})().catch((e: Error) => {
			error = e.message;
			status = 'error';
		});
	});

	const mine = $derived(characters.filter((c) => c.owner_id === auth.user?.id));
	const others = $derived(characters.filter((c) => c.owner_id !== auth.user?.id));

	function ficheHref(c: CharacterRow) {
		return `${resolve('/fiche')}?table=${encodeURIComponent(code)}&char=${encodeURIComponent(c.id)}`;
	}
	function line(c: CharacterRow) {
		const d = c.data ?? {};
		return [RANG_LABELS[d.rangTier ?? ''], d.pantheon, parentage(d)].filter(Boolean).join(' · ');
	}
</script>

<svelte:head>
	<title>{table?.name ?? 'Table'} · Scion</title>
</svelte:head>

<div class="page">
	<a class="back" href={resolve('/')}>← Mes tables</a>

	{#if status === 'loading'}
		<p class="info" aria-busy="true">Chargement de la table…</p>
	{:else if status === 'error'}
		<p class="info">Impossible de charger la table : {error}</p>
	{:else if status === 'missing' || !table}
		<p class="info">Cette table est introuvable.</p>
	{:else}
		<header class="page-head">
			<div class="ident">
				<p class="eyebrow">Table · code {table.code}{isMj ? ' · tu es MJ' : ''}</p>
				<h1 class="page-title">{table.name}</h1>
				<p class="lead">Joueurs : {members.join(', ')}</p>
			</div>
			<div class="tools">
				<UserMenu />
				<ThemePicker />
			</div>
		</header>

		<nav class="links" aria-label="Pages de la table">
			<a class="btn" href="{oldSite}journal.html?table={encodeURIComponent(table.code)}">Journal</a>
			{#if isMj}
				<a class="btn" href="{oldSite}mj.html?table={encodeURIComponent(table.code)}">Registre du MJ</a>
			{/if}
			<a class="btn" href="{oldSite}codex.html" target="_blank" rel="noopener">Codex</a>
		</nav>

		{#snippet list(title: string, rows: CharacterRow[], empty: string)}
			<section class="block">
				<h2>{title}</h2>
				{#if rows.length === 0}
					<p class="info">{empty}</p>
				{:else}
					<ul class="grid">
						{#each rows as c, i (c.id)}
							<li class="enter" style="animation-delay: {i * 60}ms">
								<a class="char surface" href={ficheHref(c)}>
									<span class="ring" aria-hidden="true">{c.data?.legendTotal ?? 0}</span>
									<span class="body">
										<span class="name">{characterName(c)}</span>
										{#if line(c)}<span class="meta">{line(c)}</span>{/if}
										{#if c.owner_id === auth.user?.id}
											<span class="meta faint">{c.visible ? 'Visible par la table' : 'Masqué aux autres joueurs'}</span>
										{/if}
									</span>
								</a>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		{/snippet}

		{@render list('Mes personnages', mine, "Tu n'as pas encore de personnage à cette table.")}
		{@render list('Les autres personnages', others, "Aucun autre personnage n'est visible pour l'instant.")}
	{/if}
</div>

<style>
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}
	.block {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.block h2 {
		font-size: 28px;
		color: var(--acc2);
	}
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
		gap: 20px;
	}
	.char {
		display: flex;
		gap: 18px;
		align-items: center;
		padding: 22px;
		color: inherit;
		text-decoration: none;
		transition:
			transform 0.35s var(--ease-out),
			box-shadow 0.35s,
			border-color 0.35s;
	}
	.char:hover {
		transform: translateY(-3px);
		border-color: color-mix(in srgb, var(--acc) 50%, var(--line));
		box-shadow: 0 18px 40px -12px color-mix(in srgb, var(--acc) 27%, transparent);
	}
	.ring {
		width: 64px;
		height: 64px;
		flex-shrink: 0;
		border-radius: 50%;
		border: 1px dashed var(--line2);
		display: grid;
		place-items: center;
		font: 400 26px var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--acc);
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}
	.name {
		font: 400 24px/1.15 var(--disp);
		color: var(--text);
	}
	.meta {
		font-size: 14px;
		color: var(--sub);
	}
	.faint {
		color: var(--muted);
	}
</style>
