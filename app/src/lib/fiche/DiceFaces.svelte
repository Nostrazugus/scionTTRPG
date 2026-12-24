<script lang="ts">
	import type { Die } from './dice.ts';

	/** Chaque dé du jet : or pour un succès, vert pour un Dé Divin, rouge pour un « 1 » qui compte, flèche pour un dé ajouté par une relance. */
	interface Props {
		dice: Die[];
		threshold: number;
		/** Les dés roulent encore. */
		rolling?: boolean;
		small?: boolean;
	}
	let { dice, threshold, rolling = false, small = false }: Props = $props();
	const none = $derived(!dice.some((x) => x.value >= threshold));
	let shown = $state<number[]>([]);
	$effect(() => {
		if (!rolling) return;
		const t = setInterval(() => (shown = dice.map(() => 1 + Math.floor(Math.random() * 10))), 80);
		return () => clearInterval(t);
	});
	const word = (x: Die) => `${x.divine ? 'Dé Divin, ' : ''}${x.value}${x.value >= threshold ? ', succès' : none && x.value === 1 ? ', moins un' : ''}${x.again ? ', dé ajouté' : ''}`;
</script>

<ul class={{ small, rolling }} aria-label="Détail des dés">
	{#each dice as x, i (i)}
		<li class={{ hit: !rolling && x.value >= threshold, bad: !rolling && none && x.value === 1, divine: x.divine }} style="--i: {i}" aria-label={rolling ? undefined : word(x)}>
			{#if x.again}<i aria-hidden="true">↻</i>{/if}
			<b aria-hidden="true">{rolling ? (shown[i] ?? 10) : x.value}</b>
		</li>
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}
	li {
		position: relative;
		width: 46px;
		height: 46px;
		display: grid;
		place-items: center;
		border: 1.5px solid var(--line2);
		border-radius: 13px;
		background: var(--bg);
		color: var(--sub);
	}
	b {
		font: 400 1.375rem var(--disp);
		font-variant-numeric: lining-nums;
	}
	.hit {
		background: var(--acc);
		border-color: var(--acc);
		color: var(--onacc);
	}
	.bad {
		border-color: #cf5b58;
		color: var(--bad);
	}
	/* Même vert que l'Ichor Divin. */
	.divine {
		border-color: #55ad74;
		color: var(--good);
	}
	.divine.hit {
		background: #55ad74;
		color: #0f0e14;
	}
	.divine.bad {
		color: var(--bad);
	}
	i {
		position: absolute;
		top: -8px;
		right: -7px;
		width: 18px;
		height: 18px;
		display: grid;
		place-items: center;
		border-radius: 50%;
		background: var(--chip);
		border: 1px solid var(--line2);
		font: 600 0.6875rem/1 var(--body);
		color: var(--acc2);
	}
	.small {
		gap: 6px;
	}
	.small li {
		width: 32px;
		height: 32px;
		border-radius: 9px;
	}
	.small b {
		font-size: 1rem;
	}
	.rolling li {
		animation: tumble 0.5s linear infinite;
		animation-delay: calc(var(--i) * -70ms);
	}
	ul:not(.rolling, .small) .hit {
		animation: land 0.4s var(--ease-spring) both;
		animation-delay: calc(var(--i) * 40ms);
	}
	@keyframes tumble {
		0% { transform: translateY(0) rotate(0); }
		50% { transform: translateY(-9px) rotate(180deg); }
		100% { transform: translateY(0) rotate(360deg); }
	}
	@keyframes land {
		from { transform: scale(0.7); }
	}
</style>
