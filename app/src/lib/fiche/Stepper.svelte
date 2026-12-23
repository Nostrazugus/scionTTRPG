<script lang="ts">
	/** Petit nombre réglé au doigt : moins, valeur, plus. */
	interface Props {
		label: string;
		value: number;
		min?: number;
		max?: number;
		note?: string;
		color?: string;
	/** Affichage de la valeur, « 7+ ». */
	text?: string;
		onpick: (value: number) => void;
	}
	let { label, value, min = 0, max = 20, note = '', color, text, onpick }: Props = $props();
</script>

<div class="stepper" role="group" aria-label={label}>
	<span class="label">{label}{#if note}<small>{note}</small>{/if}</span>
	<div class="set">
		<button type="button" aria-label="{label} : un de moins" disabled={value <= min} onclick={() => onpick(value - 1)}>−</button>
		<output style={color && (text || value > min) ? `color: ${color}` : undefined}>{text ?? value}</output>
		<button type="button" aria-label="{label} : un de plus" disabled={value >= max} onclick={() => onpick(value + 1)}>+</button>
	</div>
</div>

<style>
	.stepper {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}
	.label {
		font-size: 0.9375rem;
		color: var(--text2);
	}
	small {
		display: block;
		margin-top: 2px;
		font-size: 0.8125rem;
		color: var(--sub);
	}
	.set {
		display: flex;
		align-items: center;
		flex-shrink: 0;
	}
	button {
		width: 44px;
		height: 44px;
		padding: 0;
		border: 1px solid var(--line2);
		border-radius: 12px;
		background: none;
		font-size: 1.25rem;
		color: var(--text);
		cursor: pointer;
	}
	button:hover:not(:disabled) {
		border-color: var(--acc);
	}
	button:disabled {
		border-color: var(--line);
		color: var(--line2);
		cursor: default;
	}
	output {
		min-width: 44px;
		text-align: center;
		font: 400 1.375rem var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--text);
	}
</style>
