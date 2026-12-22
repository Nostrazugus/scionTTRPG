<script lang="ts">
	/** Liste déroulante. Une valeur absente de la liste (Codex modifié, fiche ancienne) reste affichée et gardée. */
	interface Props {
		value: string;
		options: { value: string; label?: string; disabled?: boolean }[];
		placeholder?: string;
		label?: string;
		disabled?: boolean;
		onpick: (value: string) => void;
	}
	let { value, options, placeholder = '— Choisir —', label, disabled = false, onpick }: Props = $props();
	const unknown = $derived(!!value && !options.some((o) => o.value === value));
</script>

<select aria-label={label} {disabled} {value} onchange={(e) => onpick(e.currentTarget.value)}>
	<option value="">{placeholder}</option>
	{#if unknown}<option {value}>{value}</option>{/if}
	<!-- Sans clé : quelques noms existent en double dans le Sheet. -->
	{#each options as o, i (i)}
		<option value={o.value} disabled={o.disabled && o.value !== value}>{o.label ?? o.value}</option>
	{/each}
</select>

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
		font-size: 16px;
		text-overflow: ellipsis;
	}
	select:disabled {
		opacity: 1;
		color: var(--text2);
	}
</style>
