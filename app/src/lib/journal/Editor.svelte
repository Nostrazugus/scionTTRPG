<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { buildCodex } from '#lib/codex/catalog.ts';
	import { loadScionData } from '#lib/data/scion-data.ts';
	import Remove from '#lib/registre/Remove.svelte';
	import type { Kind, Visibility } from '#lib/supabase/journal.ts';
	import { isAddress } from '#lib/supabase/images.ts';
	import ImageInput from '#lib/ui/ImageInput.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import SavePill from '#lib/ui/SavePill.svelte';
	import { placeMentions } from './places.ts';
	import SuggestPlace from './SuggestPlace.svelte';
	import Leaf from './Leaf.svelte';
	import { KINDS, longDate, sessionDate } from './journal.ts';
	import { BULLET, HEADING, linkMention, makeMentions, QUOTE, SEPARATOR } from './text.ts';
	import { MAX_IMAGES, type Writing } from './writing.svelte.ts';

	/** Écrire ou modifier un article. */
	let { w, codex, onclose }: { w: Writing; codex: string; onclose: (published?: string) => void } = $props();
	const j = $derived(w.j);
	const d = $derived(w.content);
	const draft = $derived(j.drafts.find((x) => x.id === w.draft));
	$effect(() => {
		void JSON.stringify(w.content);
		w.touch();
	});

	/** Sur téléphone, l'état de l'enregistrement laisse la ligne aux boutons. */
	const phone = new MediaQuery('(max-width: 760px)');
	let busy = $state(false);
	let error = $state('');
	let preview = $state(false);
	async function act(what: string, job: () => Promise<unknown>) {
		if (busy) return;
		busy = true;
		error = '';
		await job().catch((e: Error) => (error = `${what} : ${e.message}.`));
		busy = false;
	}
	const publish = () => act(w.entry ? 'Non enregistré' : 'Non publié', async () => onclose(await w.publish()));
	/** « Annuler » sur un article publié : on demande avant de jeter les changements. */
	let leaving = $state(false);
	const close = () => act('Brouillon non enregistré', async () => { await w.close(); onclose(); });

	/* ---------- Mise en forme ---------- */
	let area: HTMLTextAreaElement | undefined = $state();
	function put(from: number, to: number, text: string, select: [number, number]) {
		if (!area) return;
		area.focus();
		area.setRangeText(text, from, to, 'end');
		area.setSelectionRange(from + select[0], from + select[1]);
		d.body = area.value;
	}
	function wrap(mark: string) {
		if (!area) return;
		const { selectionStart: a, selectionEnd: b } = area;
		const picked = area.value.slice(a, b);
		// Les espaces au bord restent dehors : « **mot** », pas « **mot ** ».
		const [, before, words, after] = picked.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
		put(a, b, `${before}${mark}${words}${mark}${after}`, [before.length + mark.length, before.length + mark.length + words.length]);
	}
	/** Pose ou retire le signe au début de chaque ligne choisie. */
	function lines(mark: string) {
		if (!area) return;
		const v = area.value;
		const a = v.lastIndexOf('\n', area.selectionStart - 1) + 1;
		const end = v.indexOf('\n', area.selectionEnd);
		const b = end < 0 ? v.length : end;
		const all = v.slice(a, b).split('\n');
		const on = all.every((l) => l.startsWith(mark));
		const text = all.map((l) => (on ? l.slice(mark.length) : l.startsWith(mark) ? l : mark + l)).join('\n');
		put(a, b, text, [text.length, text.length]);
	}
	function separate() {
		if (!area) return;
		const v = area.value;
		const at = area.selectionEnd;
		const text = `${at && !v.slice(0, at).endsWith('\n\n') ? (v[at - 1] === '\n' ? '\n' : '\n\n') : ''}${SEPARATOR}\n\n`;
		put(at, at, text, [text.length, text.length]);
	}
	const TOOLS: [label: string, title: string, run: () => void, style?: string][] = [
		['G', 'Gras', () => wrap('**'), 'font-weight: 700'],
		['I', 'Italique', () => wrap('*'), 'font-style: italic'],
		['Titre', 'Intertitre', () => lines(HEADING)],
		['« »', 'Réplique ou citation', () => lines(QUOTE)],
		['• Liste', 'Liste', () => lines(BULLET)],
		['✦ ✦ ✦', 'Changement de scène', separate]
	];
	/** Entrée dans une liste ou une citation : la ligne suivante continue ; sur une ligne vide, elle en sort. */
	function enter(e: KeyboardEvent) {
		if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !area || area.selectionStart !== area.selectionEnd) return;
		const at = area.selectionStart;
		const from = area.value.lastIndexOf('\n', at - 1) + 1;
		const line = area.value.slice(from, at);
		const mark = [BULLET, QUOTE].find((m) => line.startsWith(m));
		if (!mark) return;
		e.preventDefault();
		if (line === mark) put(from, at, '', [0, 0]);
		else put(at, at, `\n${mark}`, [mark.length + 1, mark.length + 1]);
	}

	/* ---------- Codex ---------- */
	let find = $state.raw<ReturnType<typeof makeMentions> | null>(null);
	let tabs = $state.raw(new Map<string, string>());
	$effect(() => {
		loadScionData().then((data) => {
			const built = buildCodex(data);
			tabs = new Map([...built.tabs.values()].map((t) => [t.id, t.label]));
			find = makeMentions(built);
		}, () => {});
	});
	const mentions = $derived(find ? find(d.body, d.ignored) : []);

	/* ---------- Lieux ---------- */
	let suggesting = $state(false);
	const nearby = $derived(placeMentions(`${d.title}\n${d.body}`, j.places, [...d.places, ...d.ignored]));
	const pending = $derived(j.suggestions.filter((s) => d.suggested.includes(s.id)));

	/* ---------- Séance et signature ---------- */
	const digits = (v: string) => (v.trim() && Number(v) > 0 ? Math.floor(Number(v)) : null);
	/** La date suit le numéro tant qu'elle n'a pas été choisie à la main. */
	// svelte-ignore state_referenced_locally
	let suggested = $state(sessionDate(j.articles, d.session_number) ?? '');
	function setSession(v: string) {
		d.session_number = digits(v);
		if (!d.session_date || d.session_date === suggested) {
			suggested = sessionDate(j.articles, d.session_number) ?? '';
			d.session_date = suggested || null;
		}
	}
	const signs = $derived([
		{ label: j.nameOf(j.me), as: null as string | null, id: null as string | null },
		...j.mine.map((c) => ({ label: `${c.name} (${j.nameOf(j.me)})`, as: c.name as string | null, id: c.id as string | null })),
		// Signature d'un personnage renommé ou parti depuis : elle reste proposée.
		...(w.entry?.signed_as && !j.mine.some((c) => c.id === w.entry!.signed_character || c.name === w.entry!.signed_as) ? [{ label: `${w.entry.signed_as} (${j.nameOf(j.me)})`, as: w.entry.signed_as as string | null, id: null as string | null }] : [])
	]);
	const signed = (s: { as: string | null; id: string | null }) => (d.signed_character ? s.id === d.signed_character : s.as === d.signed_as);

	const WHO: { id: Visibility; label: string; hint: string }[] = $derived([
		{ id: 'tous', label: 'Toute la table', hint: '' },
		...(j.isMj
			? [{ id: 'cache' as const, label: 'Personne, jusqu’à ce que tu le révèles', hint: 'Il t’attend dans « En préparation ». Un clic le montre à toute la table.' }]
			: [{ id: 'mj' as const, label: 'Le MJ seulement', hint: 'Un aveu, un plan secret : les autres joueurs ne savent même pas qu’il existe.' }])
	]);

	/* ---------- Images ---------- */
	let sending = $state(false);
	let linking = $state(false);
	let address = $state('');
	async function add(file: File) {
		sending = true;
		error = '';
		await w.addImage(file).catch((e: Error) => (error = `Image non ajoutée : ${e.message}.`));
		sending = false;
	}
	function addLink(e: SubmitEvent) {
		e.preventDefault();
		error = '';
		try {
			w.addLink(address);
			address = '';
			linking = false;
		} catch (x) {
			error = `Image non ajoutée : ${(x as Error).message}.`;
		}
	}
	const publishLabel = $derived(w.entry ? 'Enregistrer' : d.visibility === 'cache' ? 'Garder caché' : d.visibility === 'mj' ? 'Envoyer au MJ' : 'Publier');
</script>

{#snippet state()}{#if !w.entry}<SavePill status={w.status} />{:else if w.dirty}<span class="sub">Modifications non enregistrées</span>{/if}{/snippet}
<header>
	<div class="ident">
		<p class="eyebrow">{w.entry ? 'Modifier' : d.visibility === 'cache' ? 'Texte caché' : 'Nouvel article'}</p>
		<h1>{d.title || 'Raconter la séance'}</h1>
	</div>
	{#if phone.current && !leaving}{@render state()}{/if}
	<div class="actions">
	{#if leaving && w.dirty}
		<button type="button" class="btn quiet" disabled={busy} onclick={close}>Abandonner mes changements</button>
		<button type="button" class="btn quiet" onclick={() => (leaving = false)}>Continuer à écrire</button>
	{:else}
		{#if !phone.current}{@render state()}{/if}
		<button type="button" class="btn quiet" aria-pressed={preview} onclick={() => (preview = !preview)}>{preview ? 'Revenir au texte' : 'Aperçu'}</button>
		<button type="button" class="btn quiet" disabled={busy} onclick={() => (w.entry && w.dirty ? (leaving = true) : close())}>{w.entry ? 'Annuler' : 'Fermer'}</button>
	{/if}
	<button type="button" class="btn primary" disabled={busy || sending || !d.body.trim()} onclick={publish}>{publishLabel}</button>
	</div>
</header>
{#if error || w.error}<p role="alert">{error || w.error}</p>{/if}
{#if draft?.mj_note}<div class="card note"><h3>Réponse du MJ</h3><p class="prose">{draft.mj_note}</p></div>{/if}

<div class="cols">
	<div class="card">
		{#if preview}<Leaf a={d} {codex} />
		{:else}
			<fieldset>
				<legend>Quel genre d’article ?</legend>
				<div class="row">{#each Object.entries(KINDS) as [k, label] (k)}<button type="button" class={['btn', { on: d.kind === k, quiet: d.kind !== k }]} aria-pressed={d.kind === k} onclick={() => (d.kind = k as Kind)}>{label}</button>{/each}</div>
			</fieldset>
			<label class="field">Titre, si tu veux <input type="text" bind:value={d.title} maxlength="200" autocomplete="off" /></label>
			<div class="row" role="toolbar" aria-label="Mise en forme">
				{#each TOOLS as [label, title, run, style] (title)}<button type="button" class="btn quiet tool" {title} aria-label={title} {style} onmousedown={(e) => e.preventDefault()} onclick={run}>{label}</button>{/each}
			</div>
			<label class="field">Texte
				<textarea class="body" bind:this={area} bind:value={d.body} onkeydown={enter} placeholder="Raconte…"></textarea>
			</label>
			<p class="sub">Pour dire qui parle dans une citation, finis-la par une ligne « — Nom ».</p>
			{#each mentions.slice(0, 3) as m (m.text)}
				<div class="mention" role="group" aria-label="{m.text}, dans le Codex">
					<p>« {m.text} » est dans le Codex. <span class="sub">En faire un lien ?</span></p>
					<div class="row">
						{#each m.entries.slice(0, 4) as e (e.id)}<button type="button" class="btn" onclick={() => (d.body = linkMention(d.body, m, e))}>{m.entries.length > 1 ? [tabs.get(e.tab), e.sub.split(' · ')[0]].filter(Boolean).join(' · ') : 'Créer le lien'}</button>{/each}
						<button type="button" class="btn quiet" onclick={() => d.ignored.push(m.text)}>Laisser en texte</button>
					</div>
				</div>
			{/each}
			<div class="stack images">
				<h3>Images</h3>
				<div class="row">
					{#each d.images as im, i (i)}
						<figure><Picture path={im.url} name="" size={110} /><button type="button" class="btn quiet" aria-label="Retirer l’image {i + 1}{isAddress(im.url) ? ' (lien)' : ''}" onclick={() => w.dropImage(i)}>Retirer</button></figure>
					{/each}
					{#if d.images.length < MAX_IMAGES}
						<ImageInput label="Ajouter une photo" quiet busy={sending} onpick={add} />
						{#if !linking}<button type="button" class="btn quiet" onclick={() => (linking = true)}>Coller un lien</button>{/if}
					{/if}
				</div>
				{#if linking && d.images.length < MAX_IMAGES}
					<form class="row" onsubmit={addLink}><input class="plain" type="url" bind:value={address} placeholder="https://…" aria-label="Adresse de l’image" /><button class="btn" disabled={!address.trim()}>Ajouter</button><button type="button" class="btn quiet" onclick={() => (linking = false)}>Annuler</button></form>
				{/if}
				<p class="sub">{MAX_IMAGES} au plus. Les photos sont réduites toutes seules.{d.visibility !== 'tous' ? ' Elles restent aussi privées que le texte.' : ''}</p>
			</div>
		{/if}
	</div>
	<div class="side">
		<div class="card">
			<h2>Séance</h2>
			<div class="session">
				<label class="field">Numéro <input type="number" min="1" step="1" inputmode="numeric" value={d.session_number ?? ''} oninput={(e) => setSession(e.currentTarget.value)} /></label>
				<label class="field">Date <input type="date" value={d.session_date ?? ''} onchange={(e) => (d.session_date = e.currentTarget.value || null)} /></label>
			</div>
			{#if suggested && d.session_date === suggested}<p class="sub">{longDate(suggested)} : date reprise des autres articles de la séance {d.session_number}.</p>{/if}
		</div>
		{#if j.places.length || !j.isMj}
			<fieldset class="card choices">
				<legend><h2>Lieux de l’article</h2></legend>
				{#if j.places.length && !j.isMj}<p class="sub">Seuls les lieux que le MJ t’a révélés sont proposés.</p>{/if}
				{#each nearby.slice(0, 3) as m (m.place.id)}
					<div class="mention" role="group" aria-label="{m.text}, lieu révélé">
						<p>« {m.text} » est dans ton texte. <span class="sub">Relier l’article à {m.place.title} ?</span></p>
						<div class="row"><button type="button" class="btn" onclick={() => d.places.push(m.place.id)}>Relier</button><button type="button" class="btn quiet" onclick={() => d.ignored.push(m.place.id)}>Non</button></div>
					</div>
				{/each}
				{#each j.places as p (p.id)}<label class="check"><input type="checkbox" bind:group={d.places} value={p.id} />{p.title}</label>{/each}
				{#each pending as s (s.id)}<p class="sub">« {s.name} », suggéré au MJ : relié s’il est révélé.</p>{/each}
				{#if !j.isMj}
					<p class="sub">{j.places.length ? 'Le lieu n’est pas dans la liste ?' : 'Le MJ n’a encore révélé aucun lieu.'}</p>
					<button type="button" class="btn quiet" onclick={() => (suggesting = true)}>Suggérer un lieu au MJ</button>
				{/if}
			</fieldset>
		{/if}
		<fieldset class="card choices">
			<legend><h2>Signature</h2></legend>
			{#each signs as s, i (i)}<label class="check"><input type="radio" name="signature" checked={signed(s)} onchange={() => { d.signed_as = s.as; d.signed_character = s.id; }} />{s.label}</label>{/each}
		</fieldset>
		<fieldset class="card choices">
			<legend><h2>Qui peut le lire ?</h2></legend>
			{#each WHO as v (v.id)}
				<label class="check"><input type="radio" name="visibilite" checked={d.visibility === v.id} onchange={() => (d.visibility = v.id)} />{v.label}</label>
				{#if v.hint && d.visibility === v.id}<p class="sub">{v.hint}</p>{/if}
			{/each}
			{#if !j.isMj && !w.entry && d.visibility === 'tous'}
				<button type="button" class="btn quiet" disabled={busy || w.blank} onclick={() => act('Relecture non demandée', () => w.share(!draft?.shared))}>{draft?.shared ? 'Ne plus le montrer au MJ' : 'Demander une relecture au MJ'}</button>
				{#if draft?.shared}<p class="sub">Le MJ peut lire ce brouillon et te laisser une note. Toi seul le publies.</p>{/if}
			{/if}
		</fieldset>
		{#if w.draft}<Remove label="Supprimer le brouillon" onremove={() => act('Brouillon non supprimé', async () => { await w.discard(); onclose(); })} />{/if}
	</div>
</div>
{#if suggesting}<SuggestPlace {j} onlink={(id) => d.suggested.push(id)} onclose={() => (suggesting = false)} />{/if}

<style>
	/* « Publier » reste à l'écran tout au long du texte. */
	header {
		position: sticky;
		z-index: 6;
		top: var(--bar-h);
		display: flex;
		align-items: center;
		gap: 10px 20px;
		margin-block: -12px;
		padding-block: 12px;
		background: var(--bg);
	}
	.ident {
		flex: 1;
		min-width: 0;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 10px;
	}
	h1 {
		font-size: clamp(1.625rem, 4vw, 2.125rem);
		line-height: 1.2;
		overflow-wrap: anywhere;
	}
	.cols {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 340px;
		align-items: start;
		gap: 20px;
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: 20px;
		min-width: 0;
	}
	fieldset {
		min-width: 0;
		margin: 0;
	}
	fieldset:not(.card) {
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		margin-bottom: 8px;
		font-size: 0.875rem;
		color: var(--sub);
	}
	/* Le titre reste dans la carte, pas à cheval sur son bord. */
	.choices legend {
		float: left;
		width: 100%;
		margin: 0;
	}
	.choices {
		gap: 6px;
	}
	.tool {
		min-width: 44px;
		padding: 0 12px;
	}
	.field .body {
		min-height: 320px;
		font-size: 1.0625rem;
		line-height: 1.6;
	}
	.mention {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 12px 16px;
		border-radius: 14px;
		background: var(--bg);
	}
	.images {
		gap: 10px;
	}
	figure {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	form .plain {
		flex: 1 1 220px;
		width: auto;
	}
	.session {
		display: grid;
		grid-template-columns: 90px minmax(0, 1fr);
		gap: 10px;
	}
	input[type='radio'] {
		flex-shrink: 0;
		width: 20px;
		height: 20px;
		margin: 0;
		accent-color: var(--acc);
	}
	.note {
		border-color: var(--acc);
		gap: 6px;
	}
	@media (max-width: 760px) {
		/* Le titre défile avec la page, ses boutons restent. */
		header {
			display: contents;
		}
		.actions {
			position: sticky;
			z-index: 6;
			top: var(--bar-h);
			gap: 8px;
			margin-block: -8px;
			padding-block: 8px;
			background: var(--bg);
		}
		.actions .btn {
			padding-inline: 14px;
		}
	}
	@media (max-width: 1000px) {
		.cols {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
