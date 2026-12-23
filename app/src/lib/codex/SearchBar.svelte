<script module lang="ts">
	export const TOGGLES: { key: keyof SearchOptions; icon: string; label: string }[] = [
		{ key: 'wholeWord', icon: '|ab|', label: 'Mot entier' },
		{ key: 'matchCase', icon: 'Aa', label: 'Respecter les majuscules' },
		{ key: 'matchAccents', icon: 'é', label: 'Respecter les accents' },
		{ key: 'nameOnly', icon: 'Nom', label: 'Chercher seulement dans le nom' }
	];
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import type { Entry } from './catalog.ts';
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

	/** Téléphone : le mode d'emploi attend derrière « ? », et les réglages dans « Options ». */
	let helping = $state(false);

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

<svelte:window onkeydown={shortcut} />

<div class="zone">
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
		{#each TOGGLES as t (t.key)}
			<button type="button" class={['opt', 'toggle', { on: options[t.key] }]} aria-pressed={options[t.key]} aria-label={t.label} title={t.label} onclick={() => (options = { ...options, [t.key]: !options[t.key] })}>
				{t.icon}
			</button>
		{/each}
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
<button type="button" class="ask" aria-expanded={helping} aria-label="Comment chercher" onclick={() => (helping = !helping)}>?</button>
</div>
<p class={['help', { helping }]}>Entrée valide un mot et permet d’en ajouter un autre. ET, OU et SAUF en majuscules marchent aussi : « Eau SAUF Ténèbres ».</p>

<style>
	.ask {
		display: none;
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
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
		padding: 8px 12px;
	}
	.search:focus-within {
		border-color: var(--acc);
	}
	.line {
		flex: 1 1 320px;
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
		border-radius: 999px;
		background: var(--acc);
		color: var(--onacc);
		animation: focus 0.35s var(--ease-out);
	}
	.term.exclude {
		background: none;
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
	.help {
		margin: -20px 0 0;
		font-size: 0.8125rem;
		color: var(--muted);
	}
	@media (max-width: 860px) {
		.zone {
			display: flex;
			align-items: center;
			gap: 8px;
		}
		.search {
			flex: 1;
			min-width: 0;
			padding: 0 8px;
			border-radius: 14px;
		}
		.line {
			flex-basis: 160px;
		}
		.toggle,
		.help:not(.helping) {
			display: none;
		}
		.help {
			margin: 0;
		}
		.ask {
			display: block;
			flex-shrink: 0;
			width: 44px;
			height: 44px;
			padding: 0;
			border: 1px solid var(--line);
			border-radius: 50%;
			background: none;
			color: var(--sub);
			cursor: pointer;
		}
		.ask[aria-expanded='true'] {
			border-color: var(--acc);
			color: var(--acc2);
		}
	}
</style>
