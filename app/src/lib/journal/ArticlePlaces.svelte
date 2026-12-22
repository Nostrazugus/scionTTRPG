<script lang="ts">
	import { linkPlaces, type Article } from '#lib/supabase/journal.ts';
	import type { Journal } from './live.svelte.ts';

	/** Les lieux dont parle un article. Le MJ les choisit aussi sur les articles des joueurs. */
	let { j, a, onplace }: { j: Journal; a: Article; onplace: (id: string) => void } = $props();
	const linked = $derived(j.placesOf(a.id));
	const canEdit = $derived(j.isMj && a.author_id !== j.me && j.places.length > 0);
	let editing = $state(false);
	let busy = $state(false);
	let error = $state('');
	async function toggle(id: string, on: boolean) {
		busy = true;
		error = '';
		await linkPlaces(a.id, on ? [id] : [], on ? [] : [id]).catch((e: Error) => (error = `Lieu non changé : ${e.message}.`));
		await j.reload();
		busy = false;
	}
</script>

{#if linked.length || canEdit}
	<div class="row places">
		{#if linked.length}<span class="sub">Lieux :</span>{/if}
		{#each linked as r (r.id)}<button type="button" class="btn quiet" onclick={() => onplace(r.id)}>{r.title}</button>{/each}
		{#if canEdit}<button type="button" class="btn quiet" aria-expanded={editing} onclick={() => (editing = !editing)}>{editing ? 'Terminé' : linked.length ? 'Changer les lieux' : 'Relier à un lieu'}</button>{/if}
	</div>
	{#if editing && canEdit}
		<fieldset disabled={busy}>
			<legend class="sub">Lieux dont parle cet article</legend>
			{#each j.places as r (r.id)}<label class="check"><input type="checkbox" checked={linked.includes(r)} onchange={(e) => toggle(r.id, e.currentTarget.checked)} />{r.title}</label>{/each}
		</fieldset>
	{/if}
	{#if error}<p role="alert">{error}</p>{/if}
{/if}

<style>
	.places .btn {
		max-width: 100%;
		white-space: normal;
		text-align: left;
	}
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
</style>
