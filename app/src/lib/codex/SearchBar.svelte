<script lang="ts">
	import { untrack } from 'svelte';
	import type { Entry } from './catalog.ts';
	import OptionList from './OptionList.svelte';
	import { formatQuery, parseQuery, unique, type Query, type SearchOptions, type Term } from './search.ts';

	interface Props {
		/** Étiquettes validées. */
		terms: Term[];
		mode: Query['mode'];
		input: string;
		options: SearchOptions;
		/** Entrées dont le nom ressemble à ce qui est tapé. */
		suggest: (text: string) => { entry: Entry; tab: string }[];
		onopen: (e: Entry) => void;
		/** La recherche donne au moins un résultat. */
		found: boolean;
	}
	let { suggest, onopen, found, terms = $bindable(), mode = $bindable(), input = $bindable(), options = $bindable() }: Props = $props();

	let field: HTMLInputElement | undefined = $state();

	/** Une aide derrière « ? », les réglages derrière « Options » (sur téléphone, avec les autres boutons du Codex). */
	let shown = $state<'' | 'options' | 'help'>('');
	const tuned = $derived(Object.values(options).some(Boolean));
	/** Un clic ailleurs, ou Échap, les referme. */
	let zone: HTMLElement | undefined = $state();
	const away = (e: Event) => {
		if (shown && !zone?.contains(e.target as Node)) shown = '';
	};

	/* ---------- Dernières recherches ---------- */
	const KEY = 'scion-codex-recherches';
	let recent: string[] = $state(readRecent());
	function readRecent(): string[] {
		try {
			const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
			return Array.isArray(saved) ? saved.filter((x) => typeof x === 'string').slice(0, 5) : [];
		} catch {
			return [];
		}
	}
	// Une recherche sans résultat (faute de frappe) n'est pas gardée.
	$effect(() => {
		const now = formatQuery({ terms, mode });
		if (now && found) untrack(() => remember(now));
	});
	/** « Eau » puis « Eau ET Ténèbres » : seule la recherche complétée est gardée. */
	function remember(now: string) {
		if (recent[0]?.startsWith(`${now} `)) return;
		recent = [now, ...recent.filter((r) => r !== now && !now.startsWith(`${r} `))].slice(0, 5);
		try {
			localStorage.setItem(KEY, JSON.stringify(recent));
		} catch {
			// Navigation privée : les recherches restent le temps de la visite.
		}
	}
	function replay(text: string) {
		const q = parseQuery(text);
		terms = unique(q.terms);
		mode = q.mode ?? 'all';
		input = '';
	}

	/* ---------- Liste sous la barre : suggestions, ou dernières recherches si rien n'est tapé ---------- */
	const uid = $props.id();
	let opened = $state(false);
	let active = $state(-1);
	const typed = $derived(parseQuery(input).terms.at(-1)?.text ?? '');
	const choices = $derived(
		input.trim()
			? typed.length > 1
				? suggest(typed).map(({ entry, tab }) => ({ key: entry.id, label: entry.name, note: tab, run: () => ((input = ''), onopen(entry)) }))
				: []
			: terms.length
				? []
				: recent.map((r) => ({ key: r, label: r, note: '', run: () => replay(r) }))
	);
	const showing = $derived(opened && choices.length > 0);
	function choose(i: number) {
		choices[i]?.run();
		opened = false;
		active = -1;
	}

	function commit(e: SubmitEvent) {
		e.preventDefault();
		if (showing && active >= 0) return choose(active);
		const q = parseQuery(input);
		terms = unique([...terms, ...q.terms]);
		if (q.mode) mode = q.mode;
		input = '';
		opened = false;
	}
	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Backspace' && !input && terms.length) terms = terms.slice(0, -1);
		if (e.key === 'Escape') {
			if (showing) opened = false;
			else input = '';
		}
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			if (!choices.length) return;
			e.preventDefault();
			opened = true;
			// -1 : retour à la saisie, au-dessus de la première ligne.
			active = ((active + 1 + (e.key === 'ArrowDown' ? 1 : -1) + choices.length + 1) % (choices.length + 1)) - 1;
		}
	}
	/** « / » pour chercher, sauf si on écrit déjà quelque part. */
	function shortcut(e: KeyboardEvent) {
		if (e.key !== '/' || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest('input, textarea, select')) return;
		e.preventDefault();
		field?.focus();
	}
</script>

<svelte:window onkeydown={shortcut} onpointerdown={away} />

<div class="zone" bind:this={zone} onkeydown={(e) => e.key === 'Escape' && (shown = '')} role="presentation">
<form
	class="search surface"
	role="search"
	onsubmit={commit}
	onfocusout={(e) => {
		if (!e.currentTarget.contains(e.relatedTarget as Node | null)) opened = false;
	}}
>
	<div class="line">
		{#each terms as t, i (`${t.exclude}${t.text}`)}
			<span class={['term', { exclude: t.exclude }]}>
				<button
					type="button"
					class="flip"
					title={t.exclude ? 'Exclu. Toucher pour l’inclure.' : 'Toucher pour exclure ce mot (SAUF).'}
					onclick={() => (terms = unique(terms.map((x, j) => (j === i ? { ...x, exclude: !x.exclude } : x))))}
				>
					{t.exclude ? 'sauf ' : ''}{t.text}
				</button>
				<button type="button" class="x" aria-label="Retirer « {t.text} »" onclick={() => (terms = terms.filter((_, j) => j !== i))}>×</button>
			</span>
		{/each}
		<input
			bind:this={field}
			bind:value={input}
			{onkeydown}
			oninput={() => ((opened = true), (active = -1))}
			onfocus={() => (opened = true)}
			onclick={() => (opened = true)}
			role="combobox"
			aria-expanded={showing}
			aria-controls="{uid}-choix"
			aria-autocomplete="list"
			aria-activedescendant={showing && active >= 0 ? `${uid}-${active}` : undefined}
			type="text"
			enterkeyhint="search"
			autocomplete="off"
			spellcheck="false"
			aria-label="Rechercher dans tout le Codex"
			placeholder={terms.length ? 'Ajouter un mot…' : 'Rechercher dans tout le Codex…'}
		/>
	</div>
	<div class="opts">
		{#if terms.filter((t) => !t.exclude).length > 1}
			<button type="button" class="opt on" onclick={() => (mode = mode === 'all' ? 'any' : 'all')} title="Toucher pour changer">
				{mode === 'all' ? 'Tous les mots' : 'Au moins un mot'}
			</button>
		{/if}
		{#if terms.length || input}
			<button type="button" class="opt" onclick={() => ((terms = []), (input = ''), field?.focus())}>Effacer</button>
		{/if}
	</div>
	{#if showing}
		<div class="choices">
			{#if !input.trim()}<p>Dernières recherches</p>{/if}
			<ul id="{uid}-choix" role="listbox" aria-label={input.trim() ? 'Entrées proposées' : 'Dernières recherches'}>
				{#each choices as c, i (c.key)}
					<!-- mousedown retenu : le champ garde le curseur, la liste ne se ferme pas avant le clic -->
					<!-- svelte-ignore a11y_click_events_have_key_events : flèches et Entrée sont gérées par le champ -->
					<li id="{uid}-{i}" role="option" aria-selected={i === active} class={{ on: i === active }} onmousedown={(e) => e.preventDefault()} onclick={() => choose(i)}>
						{c.label}{#if c.note}<span>{c.note}</span>{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</form>
	<button type="button" class={['tool', 'tune', { on: tuned || shown === 'options' }]} aria-expanded={shown === 'options'} onclick={() => (shown = shown === 'options' ? '' : 'options')}>Options</button>
	<button type="button" class={['tool', 'ask', { on: shown === 'help' }]} aria-expanded={shown === 'help'} aria-label="Comment chercher" onclick={() => (shown = shown === 'help' ? '' : 'help')}>?</button>
	{#if shown === 'options'}
		<section class="under tune" aria-label="Options de recherche"><h2>Options de recherche</h2><OptionList bind:options /></section>
	{:else if shown === 'help'}
		<section class="under" aria-label="Comment chercher"><h2>Chercher plusieurs mots</h2><p>Entrée valide un mot et permet d’en ajouter un autre. ET, OU et SAUF en majuscules marchent aussi : « Eau SAUF Ténèbres ».</p></section>
	{/if}
</div>

<style>
	.zone {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		min-width: 0;
	}
	.tool {
		flex-shrink: 0;
		min-width: 44px;
		height: 44px;
		padding: 0 14px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: none;
		font-size: 0.875rem;
		color: var(--sub);
		cursor: pointer;
	}
	.tool:hover {
		color: var(--text);
	}
	.tool.on {
		border-color: var(--acc);
		color: var(--acc2);
	}
	.ask {
		padding: 0;
		border-radius: 50%;
	}
	.under {
		position: absolute;
		z-index: 21;
		top: calc(100% + 8px);
		right: 0;
		width: min(400px, 100%);
		padding: 14px 18px;
		border: 1px solid var(--line2);
		border-radius: 16px;
		background: var(--panel);
		box-shadow: 0 20px 60px rgb(0 0 0 / 0.45);
		animation: focus 0.25s var(--ease-out);
	}
	.under h2 {
		margin-bottom: 4px;
		font: 600 0.9375rem/1.4 var(--body);
		color: var(--text);
	}
	.under p {
		margin: 0;
		font-size: 0.875rem;
		line-height: 1.5;
		color: var(--text2);
	}
	.choices {
		position: absolute;
		z-index: 20;
		top: calc(100% + 6px);
		left: 0;
		right: 0;
		max-height: min(420px, 60vh);
		overflow-y: auto;
		padding: 8px;
		border: 1px solid var(--line2);
		border-radius: 16px;
		background: var(--panel);
		box-shadow: 0 20px 60px rgb(0 0 0 / 0.45);
		animation: focus 0.25s var(--ease-out);
	}
	.choices p {
		margin: 4px 12px;
		font-size: 0.8125rem;
		color: var(--muted);
	}
	.choices ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.choices li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 2px 12px;
		min-height: 44px;
		padding: 6px 12px;
		border-radius: 10px;
		cursor: pointer;
	}
	.choices li span {
		font-size: 0.8125rem;
		color: var(--muted);
	}
	.choices li:hover,
	.choices li.on {
		background: color-mix(in srgb, var(--acc) 16%, transparent);
	}
	.search {
		position: relative;
		flex: 1 1 260px;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 12px;
		padding: 1px 10px;
		border-radius: 14px;
	}
	.search:focus-within {
		border-color: var(--acc);
	}
	.line {
		flex: 1 1 220px;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		min-width: 0;
	}
	input {
		flex: 1 1 180px;
		min-width: 0;
		min-height: 44px;
		padding: 0 6px;
		border: 0;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 1.0625rem;
		outline: none;
	}
	input::placeholder {
		color: var(--muted);
	}
	.term {
		display: inline-flex;
		align-items: center;
		margin-block: 4px;
		border-radius: 999px;
		background: none;
		box-shadow: inset 0 0 0 1px var(--acc);
		color: var(--acc2);
		animation: focus 0.35s var(--ease-out);
	}
	.term.exclude {
		box-shadow: inset 0 0 0 1px var(--line2);
		color: var(--sub);
		text-decoration: line-through;
	}
	.term button {
		min-height: 36px;
		border: 0;
		background: none;
		cursor: pointer;
		font-size: 0.875rem;
	}
	.flip {
		padding: 0 2px 0 14px;
		text-decoration: inherit;
	}
	.x {
		width: 32px;
	}
	.opts {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.opt {
		min-width: 44px;
		min-height: 40px;
		padding: 0 12px;
		border-radius: 10px;
		border: 1px solid var(--line);
		background: none;
		color: var(--muted);
		font-size: 0.8125rem;
		cursor: pointer;
		transition:
			color 0.2s,
			border-color 0.2s;
	}
	.opt:hover {
		color: var(--text);
	}
	.opt.on {
		border-color: var(--acc);
		color: var(--acc2);
	}
	@media (max-width: 860px) {
		.zone {
			gap: 8px;
		}
		.search {
			padding: 0 8px;
			flex-basis: 200px;
		}
		.line {
			flex-basis: 160px;
		}
		.tune {
			display: none;
		}
	}
</style>
