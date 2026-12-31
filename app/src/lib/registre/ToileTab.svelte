<script lang="ts" module>
	/** Où l'on regardait : revenir d'une fiche ne déplace pas la toile. */
	const last = { table: '', zoom: 0, left: 0, top: 0 };
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import { KINDS, type Campaign } from './campaign.svelte.ts';
	import { bonds } from './pj.ts';
	import type { Kind } from './registre.ts';
	import { edges, layout, linkOf, NODE, parts, segment, type Edge, type Link, type Point } from './toile.ts';

	let { c }: { c: Campaign } = $props();
	const SHOWN: Kind[] = ['pj', 'pnj', 'lieux', 'quetes', 'seances'];
	let on = $state<Record<string, boolean>>({ pj: true, pnj: true, lieux: true, quetes: true, seances: false });

	const items = $derived(c.items.filter((i) => on[i.kind]));
	const written: Link[] = $derived([
		...c.items.flatMap((i) => c.liensOf(i.id).map((l) => linkOf(i.id, l))),
		// Ce que les joueurs ont noté sur leur fiche, quand le nom est celui d'un élément du registre.
		...c.pjs.flatMap((p) => bonds(p.sheet).flatMap((b) => {
			const to = c.named(b.name);
			return to ? [{ from: p.id, to: to.id, note: b.role, fate: b.destiny, destin: b.destiny ? b.strength : 0, secret: false }] : [];
		}))
	]);
	const links = $derived([...written, ...parts(c.data.lieux, written)]);
	const lines: Edge[] = $derived(edges(new Map(items.map((i) => [i.id, i.kind])), links));

	/** Places calculées pendant cette visite, pour que rien ne saute quand un élément arrive. */
	let found: Record<string, Point> = {};
	/** Ce qui décide des places : pas les textes des liens. */
	const shape = $derived(JSON.stringify([items.map((i) => i.id), lines.map((l) => [l.from, l.to])]));
	const spots = $derived.by(() => {
		const [ids, pairs] = JSON.parse(shape) as [string[], [string, string][]];
		found = { ...found, ...layout(ids, pairs.map(([from, to]) => ({ from, to })), { ...found, ...c.v2.toile }) };
		return found;
	});
	let drag = $state<{ id: string; at: Point; from: Point; moved: boolean } | null>(null);
	const spot = (id: string): Point => (drag?.id === id && drag.moved ? drag.at : spots[id]);

	/* ---------- Cadre et échelle ---------- */
	let width = $state(0);
	// La campagne ne change pas tant que l'onglet est ouvert.
	// svelte-ignore state_referenced_locally
	const back = last.table === c.table.id;
	let wanted = $state(back ? last.zoom : 0);
	const frame = $derived.by(() => {
		const all = items.map((i) => spots[i.id]);
		if (!all.length) return { x: 0, y: 0, w: 600, h: 200 };
		const [xs, ys] = [all.map((p) => p.x), all.map((p) => p.y)];
		const [x, y] = [Math.min(...xs) - NODE.w / 2 - 30, Math.min(...ys) - NODE.h / 2 - 30];
		return { x, y, w: Math.max(...xs) + NODE.w / 2 + 30 - x, h: Math.max(...ys) + NODE.h / 2 + 30 - y };
	});
	/** Toute la toile si les noms restent lisibles ; sinon on la fait défiler. */
	const READABLE = 0.9;
	const zoom = $derived(wanted || Math.min(1, Math.max(READABLE, (width || 1000) / frame.w)));
	const scale = (by: number) => (wanted = Math.min(1.6, Math.max(0.3, zoom * by)));

	/* La première fois, elle s'ouvre centrée sur l'élément qui a le plus de liens. */
	let view: HTMLElement | undefined = $state();
	$effect(() => {
		if (!view) return;
		const box = view;
		untrack(() => {
			if (back) return box.scrollTo(last.left, last.top);
			const ties = (id: string) => lines.filter((l) => l.from === id || l.to === id).length;
			const [heart] = items.toSorted((a, b) => ties(b.id) - ties(a.id));
			const at = spots[heart.id];
			box.scrollTo((at.x - frame.x) * zoom - box.clientWidth / 2, (at.y - frame.y) * zoom - box.clientHeight / 2);
		});
	});

	/* ---------- Déplacer ---------- */
	const clientAt = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY });
	function grab(e: PointerEvent, id: string) {
		if (e.button || c.archived) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		drag = { id, at: spots[id], from: clientAt(e), moved: false };
	}
	function move(e: PointerEvent) {
		if (!drag) return;
		const [dx, dy] = [e.clientX - drag.from.x, e.clientY - drag.from.y];
		if (!drag.moved && Math.hypot(dx, dy) < 5) return;
		const start = spots[drag.id];
		drag.moved = true;
		drag.at = { x: start.x + dx / zoom, y: start.y + dy / zoom };
	}
	let dropped = false;
	function drop() {
		if (drag?.moved) {
			dropped = true;
			setTimeout(() => (dropped = false));
			const at = { x: Math.round(drag.at.x), y: Math.round(drag.at.y) };
			// Toutes les places sont retenues : les autres cadres ne bougent plus tout seuls.
			c.v2.toile = { ...c.v2.toile, ...Object.fromEntries(items.map((i) => [i.id, spots[i.id]])), [drag.id]: at };
		}
		drag = null;
	}
	function nudge(e: KeyboardEvent, id: string) {
		const by = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
		if (!by || c.archived) return;
		e.preventDefault();
		const p = spots[id];
		c.v2.toile = { ...c.v2.toile, ...Object.fromEntries(items.map((i) => [i.id, spots[i.id]])), [id]: { x: p.x + by[0], y: p.y + by[1] } };
	}
	function tidy() {
		found = {};
		c.v2.toile = {};
	}

	/* ---------- Traits ---------- */
	let near = $state('');
	const drawn = $derived(lines.flatMap((l) => {
		const s = segment(spot(l.from), spot(l.to), l.paired ? 13 : 0);
		if (!s) return [];
		// Côte à côte, chaque texte reste près de celui dont il parle.
		const t = l.paired ? 0.36 : 0.5;
		const plainLink = !l.heads && !l.fate;
		return [{ ...l, ...s, mx: s.x1 + (s.x2 - s.x1) * t, my: s.y1 + (s.y2 - s.y1) * t, thin: plainLink, label: plainLink ? '' : l.note, faded: !!near && near !== l.from && near !== l.to }];
	}));
	const friends = $derived(near ? new Set([near, ...lines.filter((l) => l.from === near || l.to === near).flatMap((l) => [l.from, l.to])]) : null);
	const title = (id: string) => c.item(id)?.title ?? '';
	/** Les liens d'un élément, dits à voix haute par un lecteur d'écran. */
	const said = (id: string) => lines.filter((l) => l.from === id || l.to === id).map((l) => `${title(l.from)} ${l.heads === 2 ? '↔' : '→'} ${title(l.to)}${l.note ? ` : ${l.note}` : ''}${l.fate ? `, Lien du Destin ${l.destin || ''}` : ''}`).join('. ');
</script>

<section class="card">
	<div class="head">
		<h2>Toile des relations</h2>
		<div class="row" role="group" aria-label="Ce qui est montré">
			{#each SHOWN as k (k)}<button type="button" class={['btn', on[k] ? 'on' : 'quiet']} aria-pressed={on[k]} onclick={() => (on[k] = !on[k])}>{KINDS[k].many}</button>{/each}
		</div>
	</div>
	{#if items.length}
		<div class="view" bind:this={view} bind:clientWidth={width} onscroll={() => Object.assign(last, { table: c.table.id, zoom: wanted, left: view!.scrollLeft, top: view!.scrollTop })}>
			<div class="size" style:width="{frame.w * zoom}px" style:height="{frame.h * zoom}px">
				<div class="plane" style:transform="scale({zoom}) translate({-frame.x}px, {-frame.y}px)">
					<svg aria-hidden="true">
						<defs>
							{#each [['tip', 'var(--sub)'], ['tip-fate', 'var(--fate)']] as [name, color] (name)}
								<marker id={name} viewBox="0 0 12 12" refX="11" refY="6" markerWidth="13" markerHeight="13" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0 12 6 0 12Z" fill={color} /></marker>
							{/each}
						</defs>
						{#each drawn as l (l.key)}
							{const tip = $derived(l.fate ? 'url(#tip-fate)' : 'url(#tip)')}
							<line class={{ fate: l.fate, thin: l.thin, secret: l.secret, faded: l.faded }} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} marker-end={l.heads ? tip : undefined} marker-start={l.heads === 2 ? tip : undefined} />
						{/each}
					</svg>
					{#each drawn as l (l.key)}
						{#if l.label || l.fate}
							<div class={['label', { faded: l.faded }]} style:left="{l.mx}px" style:top="{l.my}px" title={l.label}>{#if l.fate}<b>{l.destin || '?'}</b>{/if}{#if l.label}<span>{l.label}</span>{/if}</div>
						{/if}
					{/each}
					{#each items as i (i.id)}
						{const p = $derived(spot(i.id))}
						<button
							type="button" class={['node', i.kind, { hidden: i.hidden, faded: friends && !friends.has(i.id), held: drag?.id === i.id && drag.moved }]}
							style:left="{p.x}px" style:top="{p.y}px" title={i.title} aria-label="{KINDS[i.kind].one} : {i.title}. {said(i.id)}"
							onpointerdown={(e) => grab(e, i.id)} onpointermove={move} onpointerup={drop} onpointercancel={() => (drag = null)}
							onclick={() => !dropped && c.go(i.kind, i.id)} onkeydown={(e) => nudge(e, i.id)}
							onpointerenter={(e) => e.pointerType === 'mouse' && (near = i.id)} onpointerleave={() => (near = '')} onfocus={(e) => e.currentTarget.matches(':focus-visible') && (near = i.id)} onblur={() => (near = '')}
						>{#if c.portrait(i.id)}<Picture path={c.portrait(i.id)} name={i.title} size={38} />{/if}<span class="name">{i.title}</span></button>
					{/each}
				</div>
			</div>
		</div>
		<div class="row">
			<button type="button" class="btn quiet" aria-label="Réduire la toile" onclick={() => scale(1 / 1.25)}>−</button>
			<button type="button" class="btn quiet" aria-label="Agrandir la toile" onclick={() => scale(1.25)}>+</button>
			<button type="button" class="btn quiet" onclick={() => (wanted = Math.min(1, (width || 1000) / frame.w))}>Tout voir</button>
			{#if !c.archived}<button type="button" class="btn quiet" onclick={tidy}>Réorganiser</button>{/if}
		</div>
		<p class="sub">Une flèche : le lien va dans un seul sens. Deux pointes : il est réciproque. Deux flèches côte à côte : chacun voit l’autre à sa façon. Trait violet : Lien du Destin, le nombre donne sa puissance. Trait fin sans flèche : simple rattachement (lieu, quête) ; un lieu est relié à celui dont il fait partie. Pointillés : inconnu des PJ.</p>
		<p class="sub">Cadre bleu : PJ. Rouge : PNJ. Vert : lieux. Or : quêtes. Un clic ouvre la fiche{c.archived ? '.' : ', un glisser déplace. Les liens s’ajoutent depuis chaque fiche.'}</p>
	{:else}
		<p class="info">Rien à relier pour l’instant.</p>
	{/if}
</section>

<style>
	.card {
		--fate: color-mix(in srgb, #a66be6 70%, var(--text));
	}
	.view {
		overflow: auto;
		max-height: 74vh;
		border-radius: 14px;
		background: var(--bg);
		overscroll-behavior: contain;
	}
	.size {
		position: relative;
		margin: 0 auto;
		overflow: hidden;
	}
	.plane {
		position: absolute;
		inset: 0 auto auto 0;
		transform-origin: 0 0;
	}
	svg {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: visible;
		pointer-events: none;
	}
	line {
		stroke: var(--sub);
		stroke-width: 1.5;
		transition: opacity 0.2s;
	}
	line.thin {
		stroke: var(--line2);
	}
	line.fate {
		stroke: var(--fate);
		stroke-width: 2.5;
	}
	line.secret {
		stroke-dasharray: 6 5;
	}
	.node,
	.label {
		position: absolute;
		translate: -50% -50%;
		transition: opacity 0.2s;
	}
	.label {
		display: flex;
		align-items: center;
		gap: 6px;
		max-width: 170px;
		padding: 2px 8px;
		border-radius: 999px;
		background: var(--bg);
		font-size: 0.8125rem;
		line-height: 1.4;
		color: var(--text);
		pointer-events: none;
	}
	.label span {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.label b {
		flex-shrink: 0;
		width: 22px;
		height: 22px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--fate);
		font-weight: 600;
		color: var(--bg);
	}
	.node {
		--c: var(--line2);
		width: 168px;
		height: 52px;
		padding: 0 8px 0 6px;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		border: 1.5px solid var(--c);
		border-radius: 12px;
		background: var(--panel);
		font: 400 0.875rem/1.3 var(--body);
		color: var(--text);
		cursor: pointer;
		touch-action: none;
	}
	.node .name {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	.node:hover {
		background: var(--chip);
	}
	.node.held {
		cursor: grabbing;
		z-index: 1;
	}
	.pj {
		--c: #5a96d6;
	}
	.pnj {
		--c: #cf5b58;
	}
	.lieux {
		--c: #55ad74;
	}
	.quetes {
		--c: #d4a857;
	}
	.node.hidden {
		border-style: dashed;
	}
	.faded {
		opacity: 0.22;
	}
</style>
