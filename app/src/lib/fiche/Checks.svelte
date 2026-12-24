<script lang="ts">
	import { slide } from 'svelte/transition';
	import type { Check } from './checks.ts';
	import Go from './Go.svelte';

	/** « 2 points à vérifier » : discret, replié au départ, et chaque alerte peut être ignorée. */
	interface Props {
		charId: string;
		checks: Check[];
		ongoto: (section: string) => void;
	}
	let { charId, checks, ongoto }: Props = $props();

	const KEY = $derived(`scion-v2-alertes:${charId}`);
	function read(key: string): string[] {
		try {
			const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
			return Array.isArray(saved) ? saved.map(String) : [];
		} catch {
			return [];
		}
	}
	let ignored = $derived(read(KEY));
	function save(next: string[]) {
		ignored = next;
		try {
			localStorage.setItem(KEY, JSON.stringify(next));
		} catch {
			/* stockage indisponible : retenu le temps de la visite */
		}
	}
	const shown = $derived(checks.filter((c) => !ignored.includes(c.key)));
	const hidden = $derived(checks.length - shown.length);
	let open = $state(false);
</script>

{#if checks.length}
	<button type="button" class={['toggle', { quiet: !shown.length }]} aria-expanded={open} onclick={() => (open = !open)}>
		<span>{shown.length ? `${shown.length} point${shown.length > 1 ? 's' : ''} à vérifier` : `${hidden} alerte${hidden > 1 ? 's' : ''} ignorée${hidden > 1 ? 's' : ''}`}</span>
	</button>
	{#if open}
		<ul transition:slide={{ duration: 250 }}>
			{#each shown as c (c.key)}
				<li>
					<span>{c.text}</span>
					<span class="acts"><Go to={c.section} {ongoto}>Voir</Go><button type="button" onclick={() => save([...ignored, c.key])}>Ignorer</button></span>
				</li>
			{/each}
			{#if hidden}
				<li><span class="quiet">{hidden} alerte{hidden > 1 ? 's' : ''} ignorée{hidden > 1 ? 's' : ''}.</span><span class="acts"><button type="button" onclick={() => save([])}>Les revoir</button></span></li>
			{/if}
		</ul>
	{/if}
{/if}

<style>
	button {
		min-height: 44px;
		padding: 0;
		border: 0;
		background: none;
		font-size: 0.875rem;
		color: var(--sub);
		cursor: pointer;
	}
	button:hover {
		color: var(--text);
	}
	.toggle {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-block: -9px;
		color: var(--acc2);
	}
	.toggle::before {
		content: '';
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--acc);
	}
	.quiet,
	.toggle.quiet {
		color: var(--sub);
	}
	.toggle.quiet::before {
		background: var(--line2);
	}
	/* Sur la ligne sous le nom ; la liste ouverte prend toute la largeur. */
	.toggle span {
		text-decoration: underline;
		text-underline-offset: 4px;
	}
	ul {
		flex: 1 0 100%;
		margin: 10px 0 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0 28px;
		padding: 2px 0;
		border-top: 1px solid var(--line);
		font-size: 0.9375rem;
		line-height: 1.45;
		color: var(--text2);
	}
	.acts {
		display: flex;
		align-items: center;
		gap: 20px;
	}
</style>
