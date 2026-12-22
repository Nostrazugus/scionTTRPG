<script lang="ts">
	import { parseQuery, type Query, type SearchOptions, type Term } from './search.ts';

	interface Props {
		/** Étiquettes validées. */
		terms: Term[];
		mode: Query['mode'];
		input: string;
		options: SearchOptions;
	}
	let { terms = $bindable(), mode = $bindable(), input = $bindable(), options = $bindable() }: Props = $props();

	let field: HTMLInputElement | undefined = $state();

	const toggles: { key: keyof SearchOptions; icon: string; label: string }[] = [
		{ key: 'wholeWord', icon: '|ab|', label: 'Mot entier' },
		{ key: 'matchCase', icon: 'Aa', label: 'Respecter les majuscules' },
		{ key: 'matchAccents', icon: 'é', label: 'Respecter les accents' },
		{ key: 'nameOnly', icon: 'Nom', label: 'Chercher seulement dans le nom' }
	];

	function commit(e: SubmitEvent) {
		e.preventDefault();
		const q = parseQuery(input);
		terms = [...terms, ...q.terms.filter((t) => !terms.some((x) => x.text === t.text && x.exclude === t.exclude))];
		if (q.mode) mode = q.mode;
		input = '';
	}
	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Backspace' && !input && terms.length) terms = terms.slice(0, -1);
		if (e.key === 'Escape') input = '';
	}
	/** « / » pour chercher, sauf si on écrit déjà quelque part. */
	function shortcut(e: KeyboardEvent) {
		if (e.key !== '/' || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest('input, textarea, select')) return;
		e.preventDefault();
		field?.focus();
	}
</script>

<svelte:window onkeydown={shortcut} />

<form class="search surface" role="search" onsubmit={commit}>
	<div class="line">
		{#each terms as t, i (`${t.exclude}${t.text}`)}
			<span class={['term', { exclude: t.exclude }]}>
				<button
					type="button"
					class="flip"
					title={t.exclude ? 'Exclu. Toucher pour l’inclure.' : 'Toucher pour exclure ce mot (SAUF).'}
					onclick={() => (terms = terms.map((x, j) => (j === i ? { ...x, exclude: !x.exclude } : x)))}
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
			type="text"
			enterkeyhint="search"
			autocomplete="off"
			spellcheck="false"
			aria-label="Rechercher dans tout le Codex"
			placeholder={terms.length ? 'Ajouter un mot…' : 'Rechercher dans tout le Codex…'}
		/>
	</div>
	<div class="opts">
		{#each toggles as t (t.key)}
			<button type="button" class={['opt', { on: options[t.key] }]} aria-pressed={options[t.key]} aria-label={t.label} title={t.label} onclick={() => (options = { ...options, [t.key]: !options[t.key] })}>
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
</form>
<p class="help">Entrée valide un mot et permet d’en ajouter un autre. ET, OU et SAUF en majuscules marchent aussi : « Eau SAUF Ténèbres ».</p>

<style>
	.search {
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
		font-size: 17px;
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
		font-size: 14px;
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
		font-size: 13px;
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
		font-size: 13px;
		color: var(--muted);
	}
</style>
