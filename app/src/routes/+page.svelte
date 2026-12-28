<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import { listCopies } from '#lib/fiche/offline.ts';
	import { connected, sentence } from '#lib/supabase/failure.ts';
	import { listMyTables, joinTable, createTable, type TableRow } from '#lib/supabase/tables.ts';
	import LoadError from '#lib/ui/LoadError.svelte';
	import { complain } from '#lib/ui/toasts.svelte.ts';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';

	let tables: TableRow[] = $state([]);
	let status = $state<'loading' | 'ready' | 'error'>('loading');
	let error = $state('');

	/** Mes fiches gardées sur cet appareil, proposées quand les tables ne se chargent pas. */
	const copies = $derived(status === 'error' && auth.user ? listCopies(auth.user.id) : []);

	let joinCode = $state('');
	let newName = $state('');
	let newCode = $state('');
	let formMsg = $state('');
	let busy = $state(false);

	let retry = $state(0);
	$effect(() => {
		const id = auth.user?.id;
		void retry;
		if (!id) return;
		connected(() => listMyTables(id))
			.then((t) => {
				tables = t;
				status = 'ready';
			})
			.catch((e: Error) => {
				error = e.message;
				status = 'error';
			});
	});

	// Retour de la connexion Google, et anciens liens vers une table (?table=code).
	$effect(() => {
		if (!auth.user) return;
		const back = auth.takeReturn();
		const old = page.url.searchParams.get('table');
		const to = back ?? (old && tableHref(old.trim().toLowerCase()));
		if (to) void goto(to, { replaceState: true });
	});

	// Invitation (?join=code, ou gardée pendant la création du compte) : on rejoint la table puis on l'ouvre.
	let joining = $state(false);
	/** Un essai par invitation, et un de plus à chaque « Réessayer ». */
	let tried = '';
	$effect(() => {
		if (!auth.user) return;
		const code = page.url.searchParams.get('join') || untrack(() => auth.takeInvite());
		const attempt = `${code} ${retry}`;
		if (!code || attempt === tried) return;
		tried = attempt;
		joining = true;
		connected(() => joinTable(code, auth.user!.id, auth.displayName))
			.then((t) => goto(tableHref(t.code), { replaceState: true }))
			.catch((e: Error) => complain(e.message))
			.finally(() => (joining = false));
	});

	function tableHref(code: string) {
		return `${resolve('/table')}?code=${encodeURIComponent(code)}`;
	}

	async function run(action: () => Promise<TableRow>) {
		formMsg = '';
		busy = true;
		try {
			const t = await action();
			await goto(tableHref(t.code), { replaceState: true });
		} catch (e) {
			formMsg = sentence((e as Error).message);
		}
		busy = false;
	}

	function onJoin(e: SubmitEvent) {
		e.preventDefault();
		if (!joinCode.trim()) return void (formMsg = 'Indique un code de table.');
		run(() => joinTable(joinCode, auth.user!.id, auth.displayName));
	}

	function onCreate(e: SubmitEvent) {
		e.preventDefault();
		if (!newName.trim() || !newCode.trim()) return void (formMsg = 'Indique un nom et un code pour la table.');
		run(() => createTable(newName, newCode, auth.user!.id, auth.displayName));
	}
</script>

<svelte:head>
	<title>Mes tables · Scion</title>
</svelte:head>

<div class="page">
	<header class="page-head">
		<div class="ident">
			<p class="eyebrow">Scion</p>
			<h1 class="page-title">Mes tables</h1>
		</div>
	</header>

	{#if status === 'loading' || joining}
		<p class="info" aria-busy="true">{joining ? 'Ouverture de la table…' : 'Chargement…'}</p>
	{:else if status === 'error'}
		<LoadError what="Impossible de charger tes tables" {error} retry={() => retry++} />
		{#if copies.length}
			<h2>Tes fiches gardées sur cet appareil</h2>
			<ul class="grid">
				{#each copies as c (c.id)}
					<li><a class="table-card surface" href="{resolve('/fiche')}?char={encodeURIComponent(c.id)}"><span class="name">{c.name}</span><span class="meta">À lire sans réseau</span></a></li>
				{/each}
			</ul>
		{/if}
	{:else if tables.length === 0}
		<p class="info">Tu n'as encore rejoint aucune table. Rejoins-en une avec son code, ou crée la tienne.</p>
	{:else}
		<ul class="grid">
			{#each tables as t, i (t.id)}
				<li class="enter" style="animation-delay: {i * 60}ms">
					<a class={['table-card', 'surface', { archived: t.archived }]} href={tableHref(t.code)}>
						<span class="name">{t.name}</span>
						<span class="meta">
							Code {t.code}
							{#if t.created_by === auth.user?.id}<span class="badge">MJ</span>{/if}
							{#if t.archived}<span class="badge off">Archivée</span>{/if}
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}

	<section class="forms" id="rejoindre">
		<form class="surface box" onsubmit={onJoin}>
			<h2>Rejoindre une table</h2>
			<label class="field">Code de la table <input bind:value={joinCode} autocomplete="off" /></label>
			<button class="btn primary" disabled={busy}>Rejoindre</button>
		</form>
		<form class="surface box" onsubmit={onCreate}>
			<h2>Créer une table</h2>
			<label class="field">Nom <input bind:value={newName} autocomplete="off" /></label>
			<label class="field">Code (à donner aux joueurs) <input bind:value={newCode} autocomplete="off" /></label>
			<button class="btn" disabled={busy}>Créer et devenir MJ</button>
		</form>
	</section>
	<p class="msg" role="status" aria-live="polite">{formMsg}</p>
</div>

<style>
	.table-card.archived {
		opacity: 0.55;
	}
	.badge.off {
		background: var(--chip);
		color: var(--sub);
	}
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr));
		gap: 20px;
	}
	.table-card {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 24px;
		color: inherit;
		text-decoration: none;
		transition:
			transform 0.35s var(--ease-out),
			box-shadow 0.35s,
			border-color 0.35s;
	}
	.table-card:hover {
		transform: translateY(-3px);
		border-color: color-mix(in srgb, var(--acc) 50%, var(--line));
		box-shadow: 0 18px 40px -12px color-mix(in srgb, var(--acc) 27%, transparent);
	}
	.name {
		font: 400 1.75rem/1.1 var(--disp);
		color: var(--text);
	}
	.meta {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 0.875rem;
		color: var(--sub);
	}
	.badge {
		padding: 3px 10px;
		border-radius: 999px;
		background: none;
		box-shadow: inset 0 0 0 1px var(--acc);
		color: var(--acc2);
		font-size: 0.75rem;
		font-weight: 600;
	}
	.forms {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr));
		gap: 20px;
	}
	.box {
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding: 28px;
	}
	.box h2 {
		font-size: 1.5rem;
		color: var(--acc2);
	}
	.box .btn {
		align-self: flex-start;
	}
	.msg {
		margin: -16px 0 0;
		min-height: 1.2em;
		color: var(--acc2);
	}
</style>
