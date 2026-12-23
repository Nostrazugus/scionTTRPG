<script lang="ts">
	import type { Option } from './powers.ts';

	/** Choix dans une liste du Codex, avec la description de chaque entrée sous les yeux. */
	interface Props {
		value: string;
		options: Option[];
		placeholder: string;
		label?: string;
		disabled?: boolean;
		onpick: (value: string) => void;
	}
	let { value, options, placeholder, label, disabled = false, onpick }: Props = $props();

	let dialog = $state<HTMLDialogElement>();
	let open = $state(false);
	let query = $state('');
	const plain = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
	const words = $derived(plain(query).split(/\s+/).filter(Boolean));
	const shown = $derived(
		options.filter((o) => {
			const all = plain([o.label ?? o.value, o.facts, o.text].join(' '));
			return words.every((w) => all.includes(w));
		})
	);
	const current = $derived(options.find((o) => o.value === value)?.label ?? value);

	function show() {
		query = '';
		open = true;
		requestAnimationFrame(() => {
			dialog?.showModal();
			dialog?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'center' });
		});
	}
	function pick(v: string) {
		onpick(v);
		dialog?.close();
	}
</script>

<button type="button" class={['opener', { empty: !value }]} aria-haspopup="dialog" aria-label="{label ?? placeholder} : {current || 'à choisir'}" {disabled} onclick={show}><span>{current || placeholder}</span></button>

{#if open}
	<!-- Un clic sur le fond, hors de la fenêtre, la ferme. -->
	<dialog bind:this={dialog} aria-label={label} onclose={() => (open = false)} onclick={(e) => e.target === dialog && dialog?.close()}>
		<div class="window">
			<header>
				<h2>{label}</h2>
				<button type="button" class="close" aria-label="Fermer" onclick={() => dialog?.close()}>✕</button>
				<input type="text" bind:value={query} placeholder="Chercher un nom ou un effet" aria-label="Chercher dans la liste" />
			</header>
			<ul>
				{#each shown as o, i (i)}
					<li>
						<button type="button" class="option" aria-pressed={o.value === value} disabled={o.disabled && o.value !== value} onclick={() => pick(o.value)}>
							<span class="name">{o.label ?? o.value}{#if o.value === value}<i>choisi</i>{:else if o.disabled}<i>déjà pris</i>{/if}</span>
							{#if o.facts}<span class="facts">{o.facts}</span>{/if}
							{#if o.text}<span class="text">{o.text}</span>{/if}
						</button>
					</li>
				{:else}
					<li class="none">Rien ne correspond à « {query} ».</li>
				{/each}
			</ul>
			{#if value}<footer><button type="button" class="btn" onclick={() => pick('')}>Retirer ce choix</button></footer>{/if}
		</div>
	</dialog>
{/if}

<style>
	.opener {
		position: relative;
		width: 100%;
		min-width: 0;
		min-height: 44px;
		padding: 0 34px 0 16px;
		border-radius: 12px;
		border: 1px solid var(--line);
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 1rem;
		text-align: left;
		cursor: pointer;
	}
	.opener span {
		display: block;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.opener::after {
		content: '';
		position: absolute;
		top: 16px;
		right: 14px;
		width: 6px;
		height: 6px;
		border: solid var(--text);
		border-width: 0 2px 2px 0;
		transform: rotate(45deg);
	}
	.empty {
		color: var(--sub);
	}
	.opener:disabled {
		cursor: default;
		color: var(--text2);
	}
	/* En lecture seule, rien à choisir : pas de flèche. */
	:global(.sheet:disabled) .opener {
		padding-inline: 13px;
		border-color: transparent;
	}
	:global(.sheet:disabled) .opener::after {
		content: none;
	}
	dialog {
		width: min(720px, calc(100vw - 24px));
		max-width: none;
		height: min(780px, calc(100dvh - 24px));
		max-height: none;
		margin: auto;
		padding: 0;
		border: 1px solid var(--line2);
		border-radius: 20px;
		background: var(--panel);
		color: var(--text);
		overflow: hidden;
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.6);
	}
	.window {
		height: 100%;
		display: flex;
		flex-direction: column;
	}
	header {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 44px;
		align-items: center;
		gap: 8px;
		padding: 16px 20px;
		border-bottom: 1px solid var(--line);
	}
	h2 {
		font: 400 1.375rem var(--disp);
	}
	.close {
		width: 44px;
		height: 44px;
		border: 0;
		background: none;
		color: var(--sub);
		font-size: 1.125rem;
		cursor: pointer;
	}
	input {
		grid-column: 1 / -1;
		width: 100%;
		min-height: 44px;
		padding: 0 14px;
		border-radius: 12px;
		border: 1px solid var(--line);
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 1rem;
	}
	ul {
		flex: 1;
		min-height: 0;
		margin: 0;
		padding: 0;
		list-style: none;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	li + li {
		border-top: 1px solid var(--line);
	}
	.option {
		width: 100%;
		padding: 16px 20px;
		display: flex;
		flex-direction: column;
		gap: 6px;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.option:hover:not(:disabled) {
		background: color-mix(in srgb, var(--acc) 7%, transparent);
	}
	.option[aria-pressed='true'] {
		background: color-mix(in srgb, var(--acc) 12%, transparent);
	}
	.option:focus-visible {
		outline-offset: -3px;
	}
	.option:disabled {
		cursor: default;
		opacity: 0.55;
	}
	.name {
		font: 400 1.125rem var(--disp);
		color: var(--acc2);
	}
	i {
		margin-left: 10px;
		font: 400 0.875rem var(--body);
		color: var(--sub);
	}
	.facts {
		font-size: 0.875rem;
		color: var(--sub);
	}
	.text {
		font-size: 0.9375rem;
		line-height: 1.5;
		color: var(--text2);
		white-space: pre-line;
	}
	.none {
		padding: 24px 20px;
		color: var(--sub);
	}
	footer {
		padding: 12px 20px;
		border-top: 1px solid var(--line);
	}
</style>
