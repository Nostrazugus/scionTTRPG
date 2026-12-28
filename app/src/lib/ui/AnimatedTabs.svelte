<script lang="ts">
	/**
	 * Rangée d'onglets dont l'indicateur glisse vers l'onglet choisi
	 * (soulignement ; `pill` : dans un cadre, pour la rangée principale). Flèches gauche/droite pour naviguer au clavier.
	 */
	interface Item {
		id: string;
		label: string;
		/** Nouveautés à lire dans cet onglet. */
		badge?: number;
	}
	interface Props {
		items: Item[];
		value: string;
		label: string;
		variant?: 'pill' | 'underline';
		idPrefix?: string;
		/** Identifiant de ce que les onglets commandent. */
		panel?: string;
		onchange?: (id: string) => void;
	}

	let { items, value = $bindable(), label, variant = 'pill', idPrefix = 'tab', panel, onchange }: Props = $props();

	let buttons: HTMLButtonElement[] = $state([]);
	let list: HTMLDivElement | undefined = $state();
	let box = $state({ x: 0, w: 0, ready: false });

	function measure() {
		const i = items.findIndex((it) => it.id === value);
		const el = buttons[i];
		if (!el) return;
		box = { x: el.offsetLeft, w: el.offsetWidth, ready: true };
		// Seule la rangée d'onglets défile, jamais la page.
		if (!list) return;
		const [start, end] = [el.offsetLeft, el.offsetLeft + el.offsetWidth];
		if (start < list.scrollLeft) list.scrollTo({ left: start, behavior: 'smooth' });
		else if (end > list.scrollLeft + list.clientWidth) list.scrollTo({ left: end - list.clientWidth, behavior: 'smooth' });
	}

	$effect(() => {
		// Recalcule quand l'onglet change ou quand la liste change de taille.
		void value;
		void items.length;
		measure();
		if (!list) return;
		const ro = new ResizeObserver(measure);
		ro.observe(list);
		document.fonts?.ready.then(measure);
		return () => ro.disconnect();
	});

	function select(id: string) {
		if (id === value) return;
		value = id;
		onchange?.(id);
	}

	function onkeydown(e: KeyboardEvent) {
		const i = items.findIndex((it) => it.id === value);
		let next = -1;
		if (e.key === 'ArrowRight') next = (i + 1) % items.length;
		else if (e.key === 'ArrowLeft') next = (i - 1 + items.length) % items.length;
		else if (e.key === 'Home') next = 0;
		else if (e.key === 'End') next = items.length - 1;
		if (next < 0) return;
		e.preventDefault();
		select(items[next].id);
		buttons[next]?.focus();
	}
</script>

<div class="tabs {variant}" role="tablist" aria-label={label} bind:this={list} tabindex="-1" {onkeydown}>
	<span
		class={["indicator", { ready: box.ready }]}
		aria-hidden="true"
		style="transform: translateX({box.x}px); width: {box.w}px"
	></span>
	{#each items as item, i (item.id)}
		<button
			type="button"
			role="tab"
			id="{idPrefix}-{item.id}"
			aria-selected={item.id === value}
			aria-controls={panel}
			tabindex={item.id === value ? 0 : -1}
			class={{ active: item.id === value }}
			bind:this={buttons[i]}
			onclick={() => select(item.id)}
		>
			{item.label}{#if item.badge}<span class="badge" role="img" aria-label="{item.badge} à lire">{item.badge}</span>{/if}
		</button>
	{/each}
</div>

<style>
	.tabs {
		position: relative;
		display: flex;
		max-width: 100%;
		overflow-x: auto;
		scrollbar-width: none;
		outline: none;
	}
	.tabs::-webkit-scrollbar {
		display: none;
	}
	.indicator {
		position: absolute;
		left: 0;
		pointer-events: none;
		opacity: 0;
	}
	.indicator.ready {
		opacity: 1;
		transition:
			transform 0.5s var(--ease-spring),
			width 0.5s var(--ease-spring),
			background-color 0.5s;
	}
	button {
		position: relative;
		z-index: 1;
		flex-shrink: 0;
		border: 0;
		background: none;
		cursor: pointer;
		white-space: nowrap;
		min-height: 44px;
		font-family: var(--body);
		font-weight: 500;
		color: var(--muted);
		transition: color 0.3s;
	}
	button:hover {
		color: var(--text);
	}

	.badge {
		display: inline-grid;
		place-items: center;
		min-width: 20px;
		height: 20px;
		margin-left: 8px;
		padding: 0 5px;
		box-sizing: border-box;
		border-radius: 10px;
		background: #cf5b58;
		font-size: 0.75rem;
		font-weight: 600;
		color: #fff;
	}

	/* Encadrée (rangée principale) */
	.pill {
		align-self: flex-start;
		padding: 5px;
		gap: 2px;
		border-radius: 16px;
		background: var(--panel);
		border: 1px solid var(--line);
	}
	.pill .indicator {
		top: 5px;
		bottom: 5px;
		border-radius: 12px;
		background: linear-gradient(var(--acc), var(--acc)) bottom / calc(100% - 24px) 2px no-repeat var(--chip);
	}
	.pill button {
		padding: 0 22px;
		border-radius: 12px;
		font-size: 0.9375rem;
	}
	.pill button.active {
		color: var(--acc2);
	}

	/* Soulignement (rangée secondaire) */
	.underline {
		gap: 4px;
		border-bottom: 1px solid var(--line);
	}
	.underline .indicator {
		bottom: -1px;
		height: 2px;
		background: var(--acc);
	}
	.underline button {
		padding: 0 14px;
		font-size: 0.875rem;
	}
	.underline button.active {
		color: var(--text);
	}
</style>
