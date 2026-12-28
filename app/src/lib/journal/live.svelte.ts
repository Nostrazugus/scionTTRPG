import { characterName } from '#lib/fiche/types.ts';
import { journalFolder, removeImages } from '#lib/supabase/images.ts';
import {
	deleteArticle, getPinned, lastVisit, listArticles, listDrafts, listReveals, listSuggestions, markVisit, react, removeOldImages, watchJournal,
	type Article, type Draft, type Reveal, type Suggestion
} from '#lib/supabase/journal.ts';
import { merged, stale } from '#lib/table/people.ts';
import { Borders } from '#lib/ui/border.ts';
import type { Area, Pin } from '#lib/ui/PinMap.svelte';
import { placeColor, shownParents, shownType } from '#lib/ui/places.ts';
import { onImage, PLAIN_MAP, shownImage, type MapStyle } from '#lib/ui/mapStyle.ts';
import { characterMarks, getMapStyle, listMembers, listTableCharacters, type Member, type TableCharacter, type TableRow } from '#lib/supabase/tables.ts';

/** Tout ce que le Journal d'une table montre, tenu à jour en direct. */
export class Journal {
	readonly table: TableRow;
	readonly me: string;
	readonly isMj: boolean;
	articles = $state.raw<Article[]>([]);
	drafts = $state.raw<Draft[]>([]);
	reveals = $state.raw<Reveal[]>([]);
	/** Les lieux que j'ai suggérés ; ceux de tous les joueurs pour le MJ. */
	suggestions = $state.raw<Suggestion[]>([]);
	pinned = $state<string | null>(null);
	/** Style de la carte des lieux, choisi par le MJ ; rien tant qu'il se lit. */
	mapStyle = $state.raw<MapStyle>();
	members = $state.raw<Member[]>([]);
	characters = $state.raw<TableCharacter[]>([]);
	/** La mise à jour en direct a échoué : ce qui est à l'écran peut dater. */
	stale = $state('');
	/** Dernière visite avant celle-ci. */
	readonly #since: number | null;
	#asked = 0;

	static async open(table: TableRow, me: string): Promise<Journal | null> {
		const members = await listMembers(table.id);
		if (table.created_by !== me && !members.some((m) => m.user_id === me)) return null;
		const j = new Journal(table, me, members);
		[j.characters] = await Promise.all([listTableCharacters(table.id), j.#read()]);
		return j;
	}
	private constructor(table: TableRow, me: string, members: Member[]) {
		this.table = table;
		this.me = me;
		this.isMj = table.created_by === me;
		this.members = members;
		this.#since = lastVisit(table.id);
	}
	async #read() {
		const asked = ++this.#asked;
		const [articles, drafts, reveals, suggestions, pinned, mapStyle] = await Promise.all([listArticles(this.table.id), listDrafts(this.table.id), listReveals(this.table.id), listSuggestions(this.table.id), getPinned(this.table.id), getMapStyle(this.table.id).catch(() => this.mapStyle ?? PLAIN_MAP)]);
		// Une réponse plus récente est déjà affichée.
		if (asked !== this.#asked) return;
		this.articles = articles;
		this.drafts = drafts;
		this.reveals = reveals;
		this.suggestions = suggestions;
		this.pinned = pinned;
		this.mapStyle = mapStyle;
		if (document.visibilityState === 'visible') markVisit(this.table.id);
	}
	/** Joueurs et personnages arrivés, partis ou changés. Au mieux : sans eux, le Journal continue. */
	async #people() {
		const [who, marks] = await Promise.all([listMembers(this.table.id), characterMarks(this.table.id)]);
		const changed = stale(this.characters, marks);
		const read = changed.length ? await listTableCharacters(this.table.id, changed) : [];
		this.members = who;
		if (read.length || this.characters.length > marks.length) this.characters = merged(this.characters, marks, read);
	}
	reload = async () => {
		void this.#people().catch(() => {});
		try {
			await this.#read();
			this.stale = '';
		} catch (e) {
			this.stale = (e as Error).message;
		}
	};
	/** À appeler dans un $effect. */
	start(): () => void {
		let timer: ReturnType<typeof setTimeout> | undefined;
		// Plusieurs changements arrivent souvent ensemble.
		const soon = () => {
			clearTimeout(timer);
			timer = setTimeout(() => void this.reload(), 250);
		};
		const back = () => document.visibilityState === 'visible' && soon();
		const stop = watchJournal(this.table.id, soon);
		document.addEventListener('visibilitychange', back);
		addEventListener('online', soon);
		return () => {
			clearTimeout(timer);
			stop();
			document.removeEventListener('visibilitychange', back);
			removeEventListener('online', soon);
		};
	}

	/* ---------- Qui ---------- */
	nameOf = (id: string) => this.members.find((m) => m.user_id === id)?.display_name ?? 'Joueur parti';
	characterName = (id: string) => {
		const c = this.characters.find((x) => x.id === id);
		return c ? characterName(c) : 'personnage parti';
	};
	readonly mine = $derived(this.characters.filter((c) => c.owner_id === this.me).map((c) => ({ id: c.id, name: characterName(c) })));
	/** « Brann Olafsson (Léa) », ou « Léa ». */
	signature = (a: Pick<Article, 'signed_as' | 'author_id'>) => (a.signed_as ? `${a.signed_as} (${this.nameOf(a.author_id)})` : this.nameOf(a.author_id));
	/** Le personnage qui signe, si sa fiche m'est ouverte. Les anciens articles n'ont gardé que son nom. */
	signer(a: Article): TableCharacter | undefined {
		return a.signed_as
			? this.characters.find((c) => (a.signed_character ? c.id === a.signed_character : c.owner_id === a.author_id && (c.name === a.signed_as || characterName(c) === a.signed_as)))
			: undefined;
	}

	/* ---------- Rangement ---------- */
	/** La frise : les textes cachés du MJ sont rangés à part. */
	readonly shown = $derived(this.articles.filter((a) => a.visibility !== 'cache'));
	readonly hidden = $derived(this.articles.filter((a) => a.visibility === 'cache'));
	/** Écrits par les joueurs pour le MJ seul. */
	readonly secrets = $derived.by(() => (this.isMj ? this.articles.filter((a) => a.visibility === 'mj' && a.author_id !== this.me) : []));
	readonly myDrafts = $derived(this.drafts.filter((d) => d.author_id === this.me));
	readonly toReview = $derived(this.drafts.filter((d) => d.author_id !== this.me));

	/* ---------- Lieux ---------- */
	readonly places = $derived(this.reveals.filter((r) => r.kind === 'lieu').sort((a, b) => a.title.localeCompare(b.title, 'fr')));
	/** La table montre l'image du MJ, pas la carte du monde. */
	readonly onImage = $derived(!!shownImage(this.mapStyle));
	/** Ceux qui ont leur place sur la carte montrée. */
	readonly placed = $derived(this.places.filter((r) => r.lat !== null && onImage(r) === this.onImage));
	/** Une carte du MJ se regarde même sans épingle. */
	readonly hasMap = $derived(this.placed.length > 0 || this.onImage);
	readonly #parents = $derived(shownParents(this.places));
	readonly #full = $derived(new Set(this.#parents.values()));
	/** Leurs épingles, sans les types masqués ; le lieu ouvert reste toujours visible. */
	pins(off: string[] = [], open = ''): Pin[] {
		const shown = this.placed.filter((r) => r.id === open || !off.includes(shownType(r.subtitle)));
		const ids = new Set(shown.map((r) => r.id));
		return shown.map((r) => {
			const type = shownType(r.subtitle);
			const ring = this.#full.has(r.id);
			// Le plus proche qui a une épingle.
			const seen = new Set([r.id]);
			let up = this.#parents.get(r.id);
			while (up && !ids.has(up) && !seen.has(up)) {
				seen.add(up);
				up = this.#parents.get(up);
			}
			return { id: r.id, name: r.title, at: { lat: r.lat!, lng: r.lng! }, color: placeColor(type), ring, hint: [type, ring && 'contient d’autres lieux'].filter(Boolean).join(', '), parent: up === r.id ? undefined : up };
		});
	}
	/** Les frontières montrées. Les voisins se nomment par leur identifiant du Registre ; un lieu inconnu d'ici ne découpe rien. */
	readonly #borders = $derived.by(() => {
		const source = new Map(this.places.map((r) => [r.id, r.source]));
		return new Borders(this.placed.flatMap((r) => (r.border ? [{ id: r.source, text: r.border }] : [])), new Map([...this.#parents].map(([id, up]) => [source.get(id)!, source.get(up)!])));
	});
	readonly hasBorders = $derived(this.#borders.ids.length > 0);
	/** Celle du lieu ouvert, ou toutes sauf les types masqués. */
	areas(open: string, every: boolean, off: string[] = []): Area[] {
		return this.placed
			.filter((r) => this.#borders.has(r.source) && (r.id === open || (every && !off.includes(shownType(r.subtitle)))))
			.map((r) => ({ id: r.id, name: r.title, shape: this.#borders.shape(r.source), color: placeColor(shownType(r.subtitle)), trait: this.#borders.border(r.source)!.trait, depth: this.#borders.depth(r.source) }));
	}
	placesOf = (entry: string) => this.places.filter((r) => r.entries.some((e) => e.entry_id === entry));
	/** Ce qui s'est passé dans ce lieu, le plus récent d'abord. */
	articlesAt = (r: Reveal) => this.shown.filter((a) => r.entries.some((e) => e.entry_id === a.id));

	#fresh = (x: { author_id: string; created_at: string }) => this.#since !== null && x.author_id !== this.me && Date.parse(x.created_at) > this.#since;
	isNew = (a: Article) => this.#fresh(a);
	newComments = (a: Article) => a.comments.filter(this.#fresh).length;
	isNewComment = this.#fresh;
	isNewReveal = (r: Reveal) => !this.isMj && this.#since !== null && Date.parse(r.revealed_at) > this.#since;

	/* ---------- Gestes ---------- */
	/** Là où vont mes images. */
	get folder() {
		return journalFolder(this.table.id, this.me);
	}
	async remove(a: Article) {
		await deleteArticle(a.id);
		void removeImages(a.images.filter((i) => i.source === 'prive').map((i) => i.url));
		void removeOldImages(a.images);
		await this.reload();
	}
	async toggle(a: Article, emoji: string) {
		const on = !a.reactions.some((r) => r.user_id === this.me && r.emoji === emoji);
		const reactions = on ? [...a.reactions, { user_id: this.me, emoji }] : a.reactions.filter((r) => r.user_id !== this.me || r.emoji !== emoji);
		this.articles = this.articles.map((x) => (x.id === a.id ? { ...x, reactions } : x));
		try {
			await react(a.id, this.me, emoji, on);
		} finally {
			await this.reload();
		}
	}
}
