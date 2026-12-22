<script lang="ts">
	import RemoveButton from '#lib/fiche/RemoveButton.svelte';
	import { deleteVersion, keepVersion, listVersions, type KeptVersion } from '#lib/supabase/versions.ts';
	import type { Campaign } from './campaign.svelte.ts';

	/** Copies du registre : automatiques, ou gardées à la main. */
	let { c }: { c: Campaign } = $props();
	let versions = $state.raw<KeptVersion[] | null>(null);
	let error = $state('');
	let done = $state('');
	let name = $state('');
	let asking = $state('');
	let busy = $state(false);
	const read = async () => void (versions = await listVersions(c.table.id));
	read().catch((e: Error) => (error = `Versions indisponibles : ${e.message}.`));

	async function run(fail: string, fn: () => Promise<void>) {
		busy = true;
		error = done = '';
		try {
			await fn();
			await read();
		} catch (e) {
			error = `${fail} : ${(e as Error).message}.`;
		}
		busy = false;
	}
	const keep = (e: SubmitEvent) => {
		e.preventDefault();
		return run('Version non gardée', async () => {
			await c.saved();
			await keepVersion(c.table.id, 'nommee', name.trim());
			name = '';
			done = 'Version gardée.';
		});
	};
	const restore = (v: KeptVersion) =>
		run('Retour en arrière impossible', async () => {
			await c.restore(v.id);
			asking = '';
			done = `Registre revenu au ${when(v.created_at)}. Celui d’avant est gardé en haut de la liste.`;
		});
	const when = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
	const about = (v: KeptVersion) =>
		({ jour: 'Avant la première modification du jour', seance: `Au lancement de ${v.label || 'la séance'}`, retour: 'Avant un retour en arrière', nommee: v.label || 'Gardée à la main' })[v.kind];
</script>

<section class="card">
	<h2>Versions</h2>
	<p class="sub">Une copie est gardée chaque jour où le registre change, avant la première modification, et quand tu lances une séance. Les 30 dernières restent ; celles que tu nommes restent jusqu’à ce que tu les supprimes.</p>
	{#if !c.archived}
		<form class="row" onsubmit={keep}>
			<input class="plain" type="text" bind:value={name} maxlength="200" placeholder="Nom, par exemple : avant l’arc 3" aria-label="Nom de la version" autocomplete="off" />
			<button class="btn" disabled={busy || !name.trim()}>Garder une version maintenant</button>
		</form>
	{/if}
	{#if error}<p role="alert">{error}</p>{/if}
	{#if done}<p role="status">{done}</p>{/if}
	{#if versions?.length}
		<ul class="lines">
			{#each versions as v (v.id)}
				<li>
					<div class="stack"><span>{v.kind === 'nommee' ? about(v) : when(v.created_at)}</span><span class="sub">{v.kind === 'nommee' ? `Gardée le ${when(v.created_at)}` : about(v)}</span></div>
					{#if asking === v.id}
						<div class="row">
							<button type="button" class="btn primary" disabled={busy} onclick={() => restore(v)}>Confirmer : revenir</button>
							<button type="button" class="btn quiet" disabled={busy} onclick={() => (asking = '')}>Annuler</button>
						</div>
						<p class="sub ask">Tout le registre redevient comme à ce moment-là. Celui d’aujourd’hui est d’abord gardé dans cette liste. Les images supprimées depuis ne reviennent pas.</p>
					{:else}
						<div class="row">
							{#if !c.archived}<button type="button" class="btn quiet" disabled={busy} aria-label="Revenir à la version du {when(v.created_at)}" onclick={() => (asking = v.id)}>Revenir à celle-ci</button>{/if}
							{#if v.kind === 'nommee'}<RemoveButton what="la version {v.label}" onremove={() => run('Version non supprimée', () => deleteVersion(v.id))} />{/if}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{:else if versions}<p class="sub">Aucune version pour l’instant.</p>{/if}
</section>

<style>
	form input {
		flex: 1 1 220px;
		min-width: 0;
	}
	.ask {
		flex-basis: 100%;
	}
	.lines {
		max-height: 520px;
		overflow-y: auto;
	}
</style>
