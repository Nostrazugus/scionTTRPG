<script lang="ts">
	/** Un champ du registre : ligne, texte long ou liste de choix. */
	interface Props {
		label: string;
		value: string;
		ph?: string;
		/** Texte sur plusieurs lignes. */
		area?: boolean;
		num?: boolean;
		type?: 'text' | 'date';
		options?: readonly (string | { label: string; options: readonly string[] })[];
		/** Suggestions, sans obliger à en choisir une. */
		hints?: readonly string[];
	}
	let { label, value = $bindable(), ph, area = false, num = false, type = 'text', options, hints }: Props = $props();
	const uid = $props.id();
	const known = $derived(options?.some((o) => (typeof o === 'string' ? o === value : o.options.includes(value))));
</script>

<label class="field">
	{label}
	{#if options}
		<select bind:value>
			<!-- Une valeur d'un ancien registre, absente de la liste, reste choisie. -->
			{#if !known}<option {value}>{value}</option>{/if}
			{#each options as o (typeof o === 'string' ? o : o.label)}
				{#if typeof o === 'string'}<option value={o}>{o}</option>
				{:else}<optgroup label={o.label}>{#each o.options as x (x)}<option value={x}>{x}</option>{/each}</optgroup>{/if}
			{/each}
		</select>
	{:else if area}
		<textarea rows="2" bind:value placeholder={ph}></textarea>
	{:else}
		<input {type} bind:value placeholder={ph} autocomplete="off" inputmode={num ? 'decimal' : undefined} list={hints && uid} />
		{#if hints}<datalist id={uid}>{#each hints as h (h)}<option value={h}></option>{/each}</datalist>{/if}
	{/if}
</label>
