<script lang="ts">
	import RemoveButton from '#lib/fiche/RemoveButton.svelte';
	import Chooser from './Chooser.svelte';
	import { KINDS, type Campaign } from './campaign.svelte.ts';
	import type { Lien } from './registre.ts';

	/** Liens de l'élément affiché : ceux qu'il a, ceux qui mènent à lui, et ce qu'en disent les fiches des joueurs. */
	let { c, id }: { c: Campaign; id: string } = $props();
	const bounds = $derived(c.bounds(id));
	const me = $derived(c.item(id)!);
	const destiny = $derived(me.kind === 'pj' ? [] : c.bondsTo(me.title));

	let adding = $state(false);
	const BLANK = { note: '', destin: 0, secret: false, both: false };
	let draft = $state({ ...BLANK });
	function link(to: string) {
		if (!to) return;
		const { both, ...rest } = $state.snapshot(draft);
		c.setLiens(id, [...c.liensOf(id), { id: to, ...rest }]);
		if (both && !c.liensOf(to).some((l) => l.id === id)) c.setLiens(to, [...c.liensOf(to), { id, ...rest }]);
		draft = { ...BLANK };
		adding = false;
	}
	const change = (to: string, patch: Partial<Lien>) => c.setLiens(id, c.liensOf(id).map((l) => (l.id === to ? { ...l, ...patch } : l)));
	let open = $state('');
</script>

{#snippet strength(value: number, onpick: (n: number) => void)}
	<label class="field">Lien du Destin
		<select value={String(value)} onchange={(e) => onpick(Number(e.currentTarget.value))}>
			<option value="0">Non, lien ordinaire</option>
			{#each [1, 2, 3, 4, 5] as n (n)}<option value={String(n)}>Oui, puissance {n}</option>{/each}
		</select>
	</label>
{/snippet}
{#snippet marks(l: Lien, kind: string)}
	<span class="row">
		{#if l.destin}<span class="chip gold">Destin {l.destin}</span>{/if}
		{#if l.secret}<span class="chip secret">Inconnu des PJ</span>{/if}
		<span class="chip">{kind}</span>
	</span>
{/snippet}

<section class="card">
	<div class="head">
		<h2>Liens</h2>
		{#if !c.archived}<button type="button" class="btn quiet" aria-expanded={adding} onclick={() => (adding = !adding)}>{adding ? 'Annuler' : 'Ajouter'}</button>{/if}
	</div>
	{#if adding && !c.archived}
		<div class="stack">
			<label class="field">Nature du lien <input type="text" bind:value={draft.note} placeholder="Rival, son repaire, lui doit une faveur…" autocomplete="off" /></label>
			{@render strength(draft.destin, (n) => (draft.destin = n))}
			<label class="check"><input type="checkbox" bind:checked={draft.both} /> Réciproque : le même lien dans l’autre sens</label>
			<label class="check"><input type="checkbox" bind:checked={draft.secret} /> Inconnu des PJ</label>
			<Chooser {c} kinds={['pj', 'pnj', 'lieux', 'quetes', 'seances']} label="Avec qui ou quoi ?" without={[id, ...bounds.out.map((b) => b.item.id)]} onpick={link} />
		</div>
	{/if}
	{#if bounds.out.length}
		<ul class="lines">
			{#each bounds.out as { item, lien } (item.id)}
				<li>
					<div class="stack">
						<button type="button" class="go" onclick={() => c.go(item.kind, item.id)}>{item.title}</button>
						{#if lien.note}<span class="sub">{lien.note}</span>{/if}
					</div>
					{@render marks(lien, KINDS[item.kind].one)}
					{#if !c.archived}<button type="button" class="btn quiet" aria-expanded={open === item.id} aria-label="Modifier le lien avec {item.title}" onclick={() => (open = open === item.id ? '' : item.id)}>{open === item.id ? 'Fermer' : 'Modifier'}</button>{/if}
					{#if open === item.id && !c.archived}
						<div class="edit stack">
							<label class="field">Nature du lien <input type="text" value={lien.note} oninput={(e) => change(item.id, { note: e.currentTarget.value })} autocomplete="off" /></label>
							{@render strength(lien.destin ?? 0, (n) => change(item.id, { destin: n }))}
							<div class="row between">
								<label class="check"><input type="checkbox" checked={lien.secret} onchange={(e) => change(item.id, { secret: e.currentTarget.checked })} /> Inconnu des PJ</label>
								<RemoveButton what="le lien avec {item.title}" onremove={() => c.setLiens(id, c.liensOf(id).filter((l) => l.id !== item.id))} />
							</div>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{:else if !adding}
		<p class="sub">Aucun lien pour l’instant.</p>
	{/if}
	{#if bounds.back.length}
		<h3>Mentionné par</h3>
		<ul class="lines">
			{#each bounds.back as { item, lien } (item.id)}
				<li>
					<div class="stack">
						<button type="button" class="go" onclick={() => c.go(item.kind, item.id)}>{item.title}</button>
						{#if lien.note}<span class="sub">{lien.note}</span>{/if}
					</div>
					{@render marks(lien, KINDS[item.kind].one)}
				</li>
			{/each}
		</ul>
	{/if}
	{#if destiny.length}
		<h3>D’après les fiches des joueurs</h3>
		<ul class="lines">
			{#each destiny as { pj, bond }, i (i)}
				<li>
					<div class="stack"><button type="button" class="go" onclick={() => c.go('pj', pj.id)}>{pj.name}</button>{#if bond.role}<span class="sub">{bond.role}</span>{/if}</div>
					<span class={['chip', { gold: bond.destiny }]}>{bond.destiny ? 'Destin' : 'Lien'}{bond.strength ? ` ${bond.strength}` : ''}</span>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.edit {
		flex-basis: 100%;
		padding: 12px;
		border-radius: 14px;
		background: var(--bg);
	}
	.between {
		justify-content: space-between;
	}
</style>
