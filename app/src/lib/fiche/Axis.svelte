<script lang="ts">
	/** Balance entre deux Vertus, de −2 à +2. */
	interface Props {
		title: string;
		left: string;
		right: string;
		value: number;
		/** Les deux Vertus au-dessus des points : pour une colonne étroite. */
		tall?: boolean;
		onpick: (value: number) => void;
	}
	let { title, left, right, value, tall = false, onpick }: Props = $props();
	const describe = (v: number) => (v === 0 ? 'équilibré' : `${Math.abs(v)} vers ${v < 0 ? left : right}`);
</script>

<div class={['axis', { tall }]}>
	{#if !tall}<h3>{title}</h3>{/if}
	<div class="row">
		<span class={{ lean: value < 0 }}>{left}</span>
		<div class="marks" role="group" aria-label={title}>
			{#each [-2, -1, 0, 1, 2] as v (v)}
				<button type="button" class={{ on: v === value }} aria-label={describe(v)} aria-pressed={v === value} onclick={() => onpick(v)}></button>
			{/each}
		</div>
		<span class={['right', { lean: value > 0 }]}>{right}</span>
	</div>
</div>

<style>
	.axis {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	h3 {
		font: 500 0.875rem var(--body);
		color: var(--sub);
	}
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: center;
		gap: 12px;
	}
	span {
		font: 400 1.125rem var(--disp);
		color: var(--text2);
		text-align: right;
		overflow-wrap: anywhere;
		transition: color 0.3s;
	}
	.right {
		text-align: left;
	}
	.lean {
		color: var(--acc);
	}
	.marks {
		display: flex;
		background: linear-gradient(var(--line2), var(--line2)) center / calc(100% - 40px) 1px no-repeat;
	}
	button {
		width: 40px;
		height: 44px;
		padding: 0;
		border: 0;
		background: none;
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	button::before {
		content: '';
		width: 14px;
		height: 14px;
		border-radius: 50%;
		border: 1.5px solid var(--line2);
		background: var(--panel);
		transition: transform 0.35s var(--ease-spring);
	}
	button.on::before {
		background: var(--acc);
		border-color: var(--acc);
		transform: scale(1.6);
	}
	.tall .row {
		grid-template: 'left right' 'marks marks' / 1fr 1fr;
		gap: 0 12px;
	}
	.tall .marks {
		grid-area: marks;
		justify-content: space-between;
	}
	.tall span {
		grid-area: left;
		font-size: 1rem;
		text-align: left;
	}
	.tall .right {
		grid-area: right;
		text-align: right;
	}
	button:disabled {
		cursor: default;
	}
	@media (max-width: 640px) {
		.row {
			gap: 6px;
		}
		button {
			width: 34px;
		}
		span {
			font-size: 1rem;
		}
	}
</style>
