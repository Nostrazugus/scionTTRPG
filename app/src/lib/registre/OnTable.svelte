<script lang="ts">
	import type { Campaign } from './campaign.svelte.ts';
	import type { Quete } from './registre.ts';

	/** « Acte de groupe de la table » : montrer cette quête dans le bloc « Quête de groupe » de la Table. */
	let { c, q, editing }: { c: Campaign; q: Quete; editing: boolean } = $props();
	const g = $derived(c.group);
	const on = $derived(g.id === q.id);
	const asking = $derived(g.asking?.id === q.id ? g.asking : null);
</script>

{#if editing}
	<div class={['box', { on: on || asking }]}>
		<label class="check">
			<input type="checkbox" checked={on || !!asking} disabled={g.busy || c.archived} onchange={() => void (on || asking ? g.drop() : g.choose(q.id))} />
			<span>Acte de groupe de la table<small>{on ? 'Le bloc « Quête de groupe » de la Table montre cette quête : son titre, son résumé et les jalons atteints.' : 'Pour montrer cette quête dans le bloc « Quête de groupe » de la Table.'}</small></span>
		</label>
		{#if asking}
			<div class="stack" role="alert">
				<p>La Table montre déjà ceci. Le remplacer par cette quête ?</p>
				<blockquote class="prose">{asking.quest.body.trim() || 'Pas de texte.'}{#if asking.steps.length}<span class="sub">Étapes : {asking.steps.map((s) => s.body).join(', ')}</span>{/if}</blockquote>
				<div class="row"><button type="button" class="btn primary" onclick={() => g.replace()}>Remplacer</button><button type="button" class="btn quiet" onclick={() => (g.asking = null)}>Garder ce texte</button></div>
			</div>
		{/if}
	</div>
{/if}
{#if on && g.crossed && !c.archived}
	<div class="box on stack" role="alert">
		<p>{g.crossed.updated_by === c.me ? 'Tu as' : `${c.nameOf(g.crossed.updated_by ?? '')} a`} écrit un autre texte sur la Table :</p>
		<blockquote class="prose">{g.crossed.body || '(texte vidé)'}</blockquote>
		<div class="row"><button type="button" class="btn" onclick={() => g.takeTheirs()}>En faire le résumé de la quête</button><button type="button" class="btn quiet" onclick={() => g.keepMine()}>Remettre le mien sur la Table</button></div>
	</div>
{/if}
{#if g.error && (on || editing)}<p class="sub" role="alert">{g.error} {#if on}<button type="button" class="go" onclick={() => void g.push()}>Réessayer</button>{/if}</p>{/if}

<style>
	.box {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 8px 16px;
		border: 1px solid var(--line);
		border-radius: 14px;
	}
	.on {
		border-color: var(--acc);
	}
	.stack {
		padding-block: 8px 12px;
		gap: 10px;
	}
	.check {
		align-items: flex-start;
		padding-block: 8px;
	}
	small {
		display: block;
		margin-top: 2px;
		font-size: 0.875rem;
		color: var(--sub);
	}
	blockquote {
		max-height: 240px;
		overflow-y: auto;
		margin: 0;
		padding: 10px 14px;
		border-radius: 12px;
		background: var(--bg);
		line-height: 1.5;
		overflow-wrap: anywhere;
	}
	blockquote .sub {
		display: block;
		margin-top: 6px;
	}
</style>
