<script lang="ts">
	import CodexPick from './CodexPick.svelte';
	import type { Option } from './powers.ts';

	/** Liste déroulante, ou fenêtre de choix quand les options ont une description. Une valeur absente de la liste (Codex modifié, fiche ancienne) reste affichée et gardée. */
	interface Props {
		value: string;
		options: Option[];
		placeholder?: string;
		label?: string;
		disabled?: boolean;
		/** Met en couleur le nom, avant le tiret. */
		accent?: boolean;
		onpick: (value: string) => void;
	}
	let { value, options, placeholder = '— Choisir —', label, disabled = false, accent = false, onpick }: Props = $props();
	const unknown = $derived(!!value && !options.some((o) => o.value === value));
	/** Une liste native n'a qu'une couleur : le texte choisi est redessiné par-dessus. */
	const shown = $derived(accent && value ? (options.find((o) => o.value === value)?.label ?? value).split(' — ') : null);
</script>

{#snippet list()}
	<select class={{ clear: shown }} aria-label={label} {disabled} {value} onchange={(e) => onpick(e.currentTarget.value)}>
		<option value="">{placeholder}</option>
		{#if unknown}<option {value}>{value}</option>{/if}
		<!-- Sans clé : quelques noms existent en double dans le Sheet. -->
		{#each options as o, i (i)}
			<option value={o.value} disabled={o.disabled && o.value !== value}>{o.label ?? o.value}</option>
		{/each}
	</select>
{/snippet}

{#if options.some((o) => o.text)}
	<CodexPick {value} {options} {placeholder} {label} {disabled} {onpick} />
{:else if accent}
	<div class="over">
		{@render list()}
		{#if shown}<span aria-hidden="true"><b>{shown[0]}</b>{#if shown.length > 1}{` — ${shown.slice(1).join(' — ')}`}{/if}</span>{/if}
	</div>
{:else}
	{@render list()}
{/if}

<style>
	select {
		width: 100%;
		min-width: 0;
		min-height: 44px;
		padding: 0 12px;
		border-radius: 12px;
		border: 1px solid var(--line);
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 1rem;
		text-overflow: ellipsis;
	}
	.over {
		position: relative;
		min-width: 0;
	}
	.over span {
		position: absolute;
		inset: 1px 34px 1px 17px;
		font-size: 1rem;
		line-height: 2.625rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		color: var(--text);
		pointer-events: none;
	}
	/* La flèche native prend la couleur du texte, ici effacé. */
	.over:has(.clear)::after {
		content: '';
		position: absolute;
		top: 17px;
		right: 7px;
		width: 5px;
		height: 5px;
		border: solid var(--text);
		border-width: 0 2px 2px 0;
		transform: rotate(45deg);
		pointer-events: none;
	}
	b {
		font-weight: 400;
		color: var(--acc);
	}
	.clear {
		color: transparent !important;
	}
	option {
		background: var(--bg);
		color: var(--text);
	}
	select:disabled {
		opacity: 1;
		color: var(--text2);
	}
	/* En lecture seule, rien à dérouler : pas de flèche. */
	:global(.sheet:disabled) select {
		appearance: none;
	}
	:global(.sheet:disabled) .over::after {
		content: none;
	}
	:global(.sheet:disabled) .over span {
		inset-inline: 13px;
	}
</style>
