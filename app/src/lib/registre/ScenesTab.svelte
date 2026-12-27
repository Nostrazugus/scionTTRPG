<script lang="ts">
	import Chooser from './Chooser.svelte';
	import Defis from './Defis.svelte';
	import EditHead from './EditHead.svelte';
	import Listing from './Listing.svelte';
	import MjNotes from './MjNotes.svelte';
	import Rich from './Rich.svelte';
	import Split from './Split.svelte';
	import Tags from './Tags.svelte';
	import Txt from './Txt.svelte';
	import { KINDS, type Campaign } from './campaign.svelte.ts';
	import { titleOf } from './registre.ts';

	let { c, id, editing, onedit }: { c: Campaign; id: string; editing: boolean; onedit: (on: boolean) => void } = $props();
	const s = $derived(c.get('scenes', id));
	/** Ses séances : une scène peut être reprise dans plusieurs. */
	const sessions = $derived(c.data.seances.filter((x) => x.scenes?.includes(id)));
	const place = $derived(s && c.item(s.lieu));
	const npcs = $derived(s ? s.qui.flatMap((x) => c.get('pnj', x) ?? []) : []);
	const items = $derived(c.of('scenes').toReversed());
	const without = (list: string[], x: string) => list.filter((y) => y !== x);
	const inSession = (x: string) => c.data.seances.some((y) => y.scenes?.includes(x));
</script>

{#snippet people(title: string, key: 'qui' | 'quetes', kinds: ('pj' | 'pnj' | 'quetes')[], empty: string)}
	<section class="card">
		<h2>{title}</h2>
		{#if s![key].length}
			<ul class="lines">
				{#each s![key] as x (x)}
					{const i = $derived(c.item(x))}
					<li>
						{#if i}<button type="button" class="go" onclick={() => c.go(i.kind, i.id)}>{i.title}</button><span class="row"><span class="chip">{i.kind === 'quetes' ? c.get('quetes', x)!.type : KINDS[i.kind].one}</span>{@render drop(x, i.title)}</span>
						{:else}<span class="sub">Élément introuvable</span>{@render drop(x, 'cet élément')}{/if}
					</li>
				{/each}
			</ul>
		{:else}<p class="sub">{empty}</p>{/if}
		{#if !c.archived}<Chooser {c} {kinds} label="Ajouter" without={s![key]} onpick={(x) => x && (s![key] = [...s![key], x])} />{/if}
		{#if key === 'qui' && npcs.length && !c.archived}<button type="button" class="btn primary" onclick={() => c.enter(npcs)}>Lancer le combat avec eux</button>{/if}
	</section>
	{#snippet drop(x: string, name: string)}{#if !c.archived}<button type="button" class="btn quiet" aria-label="Retirer {name}" onclick={() => (s![key] = without(s![key], x))}>Retirer</button>{/if}{/snippet}
{/snippet}

<Split open={!!s} back="Les scènes" onback={() => c.go('scenes')}>
	{#snippet list()}
		<Listing
			title="Scènes" {items} selected={id} action={!c.archived && 'Nouvelle'} empty="Aucune scène.{c.archived ? '' : ' Crée la première.'}" onaction={() => c.add('scenes')} onopen={(x) => c.go('scenes', x)}
			modes={[{ label: 'Toutes' }, { label: 'À venir', keep: (i) => !c.get('scenes', i.id)?.faite }, { label: 'Déroulées', keep: (i) => !!c.get('scenes', i.id)?.faite }, { label: 'Sans séance', keep: (i) => !inSession(i.id) }]}
		/>
	{/snippet}
	{#if s}
		{#key s.id}
			<section class="card">
				{#if editing}
					<EditHead title="Scène" what="la scène" onremove={() => c.remove('scenes', s.id)} ondone={() => onedit(false)} />
					<Txt label="Titre" bind:value={s.titre} />
					<Txt label="Description" bind:value={s.description} area />
					<div class="two">
						<Chooser {c} kinds={['lieux']} label="Lieu" value={s.lieu} none="Aucun" onpick={(x) => (s.lieu = x)} />
						<label class="field">Ajouter à une séance
							<select onchange={(e) => { const to = c.get('seances', e.currentTarget.value); if (to) to.scenes = [...(to.scenes ?? []), s.id]; e.currentTarget.value = ''; }}>
								<option value="">Choisir…</option>
								{#each c.sessions.filter((x) => !x.scenes?.includes(s.id)) as x (x.id)}<option value={x.id}>{titleOf('seances', x)}</option>{/each}
							</select>
						</label>
					</div>
					<Tags e={s} />
				{:else}
					<div class="head">
						<h2 class="title">{s.titre || 'Sans nom'}</h2>
						{#if !c.archived}<div class="row"><button type="button" class="btn primary" onclick={() => onedit(true)}>Modifier</button><button type="button" class="btn" onclick={() => c.copy('scenes', s.id)}>Séparer la scène</button></div>{/if}
					</div>
					<div class="row">
						{#each sessions as x (x.id)}<button type="button" class="chip" onclick={() => c.go('seances', x.id)}>{titleOf('seances', x)}</button>{/each}
						{#if place}<button type="button" class="chip" onclick={() => c.go('lieux', place.id)}>{place.title}</button>{/if}
						{#if s.cache}<span class="chip secret">Inconnue des PJ</span>{/if}
						{#each s.tags as t (t)}<span class="chip">#{t}</span>{/each}
					</div>
					<Rich {c} text={s.description} />
				{/if}
				<label class="check"><input type="checkbox" bind:checked={s.faite} disabled={c.archived} /> Déroulée</label>
				{#if !editing && !c.archived}<p class="sub">« Séparer la scène » en crée une copie que tu modifies à la main, pour une scène jouée en deux fois.</p>{/if}
			</section>
			<Defis {c} e={s} />
			<div class="two">
				{@render people('Qui est là', 'qui', ['pnj', 'pj'], 'Personne pour l’instant.')}
				{@render people('Quêtes liées', 'quetes', ['quetes'], 'Aucune quête liée.')}
			</div>
			{#if !editing}<MjNotes {c} e={s} onwrite={(patch) => Object.assign(s, patch)} />{/if}
		{/key}
	{:else if items.length}
		<p class="info">Choisis une scène dans la liste.</p>
	{/if}
</Split>
