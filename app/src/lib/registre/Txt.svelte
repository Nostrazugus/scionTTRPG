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
		options?: readonly string[];
		/** Suggestions, sans obliger à en choisir une. */
		hints?: readonly string[];
	}
	let { label, value = $bindable(), ph, area = false, num = false, type = 'text', options, hints }: Props = $props();
	const uid = $props.id();
</script>

<label class="field">
	{label}
	{#if options}
		<select bind:value>
			<!-- Une valeur d'un ancien registre, absente de la liste, reste choisie. -->
			{#each options.includes(value) ? options : [value, ...options] as o (o)}<option value={o}>{o}</option>{/each}
		</select>
	{:else if area}
		<textarea rows="2" bind:value placeholder={ph}></textarea>
	{:else}
		<input {type} bind:value placeholder={ph} autocomplete="off" inputmode={num ? 'decimal' : undefined} list={hints && uid} />
		{#if hints}<datalist id={uid}>{#each hints as h (h)}<option value={h}></option>{/each}</datalist>{/if}
	{/if}
</label>
