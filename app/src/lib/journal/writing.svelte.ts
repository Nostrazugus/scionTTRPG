import type { SaveState } from '#lib/autosave.svelte.ts';
import { removeImages, uploadImage } from '#lib/supabase/images.ts';
import { addArticle, addDraft, deleteDraft, linkPlaces, removeOldImages, suggestionEntry, updateArticle, updateDraft, type Article, type ArticleValues, type Draft, type DraftContent, type JournalImage, type Visibility } from '#lib/supabase/journal.ts';
import { complain } from '#lib/ui/toasts.svelte.ts';
import { lastSession } from './journal.ts';
import type { Journal } from './live.svelte.ts';

export const MAX_IMAGES = 4;
const WAIT = 900;
const BLANK: DraftContent = { title: '', body: '', kind: 'recit', session_number: null, session_date: null, signed_as: null, signed_character: null, visibility: 'tous', images: [], ignored: [], places: [], suggested: [] };

/** Un article en cours d'écriture : nouveau (gardé en brouillon sur le compte), repris, ou déjà publié. */
export class Writing {
	readonly j: Journal;
	/** L'article déjà publié qu'on modifie. */
	readonly entry: Article | null;
	content: DraftContent = $state()!;
	status = $state<SaveState>('saved');
	error = $state('');
	draft = $state('');
	#kept = $state('');
	#timer: ReturnType<typeof setTimeout> | undefined;
	#saving: Promise<void> | null = null;
	#closed = false;
	/** Lieux déjà reliés à l'ouverture. */
	readonly #linked: string[];
	/** Images retirées : leur fichier ne part qu'une fois le texte enregistré. */
	#dropped: JournalImage[] = [];

	constructor(j: Journal, from: { entry?: Article; draft?: Draft; visibility?: Visibility; places?: string[]; text?: { title: string; body: string } } = {}) {
		this.j = j;
		this.entry = from.entry ?? null;
		this.draft = from.draft?.id ?? '';
		const { entry } = from;
		const values = entry && Object.fromEntries((Object.keys(BLANK) as (keyof DraftContent)[]).flatMap((k) => (k in entry ? [[k, entry[k as keyof ArticleValues]]] : [])));
		// Un nouvel article parle d'ordinaire de la dernière séance racontée.
		this.content = structuredClone({ ...BLANK, ...(!entry && !from.draft && lastSession(j.articles)), ...(from.visibility && { visibility: from.visibility }), ...from.text, ...from.draft?.content, ...values });
		this.#linked = entry ? j.placesOf(entry.id).map((r) => r.id) : [];
		if (entry) this.content.places = [...this.#linked];
		else if (from.places) this.content.places = from.places;
		this.#kept = this.#now;
	}
	get #now() {
		return JSON.stringify(this.content);
	}
	get dirty() {
		return this.#now !== this.#kept;
	}
	get blank() {
		return !this.content.title.trim() && !this.content.body.trim() && !this.content.images.length;
	}
	/** Ce qui serait perdu en quittant maintenant. */
	get unsaved() {
		return !this.#closed && this.dirty && !(this.blank && !this.draft && !this.entry);
	}

	/** À chaque frappe. Un article déjà publié ne change que sur « Enregistrer ». */
	touch() {
		if (this.entry || this.#closed || !this.unsaved) return;
		if (this.status !== 'error') this.status = 'pending';
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => void this.save().catch(() => {}), WAIT);
	}
	async save(): Promise<void> {
		clearTimeout(this.#timer);
		await this.#saving?.catch(() => {});
		if (this.entry || this.#closed || !this.unsaved) return;
		this.#saving = this.#write();
		try {
			await this.#saving;
		} finally {
			this.#saving = null;
		}
	}
	async #write() {
		const text = this.#now;
		const content = JSON.parse(text) as DraftContent;
		const gone = this.#dropped.splice(0);
		try {
			if (this.draft) await updateDraft(this.draft, { content });
			else this.draft = await addDraft(this.j.table.id, content);
			this.#kept = text;
			this.status = this.#now === text ? 'saved' : 'pending';
			this.error = '';
			this.#forget(gone);
		} catch (e) {
			this.#dropped.push(...gone);
			this.status = 'error';
			this.error = `Brouillon non enregistré : ${(e as Error).message}. Garde cette page ouverte, je réessaie.`;
			this.#timer = setTimeout(() => void this.save().catch(() => {}), 10_000);
			throw e;
		}
	}
	#forget(images: JournalImage[]) {
		const kept = new Set(this.content.images.map((i) => i.url));
		const gone = images.filter((i) => !kept.has(i.url));
		void removeImages(gone.filter((i) => i.source === 'prive').map((i) => i.url));
		void removeOldImages(gone);
	}

	async addImage(file: File) {
		const url = await uploadImage(this.j.folder, file);
		if (this.#closed || this.content.images.length >= MAX_IMAGES) return void removeImages([url]);
		this.content.images.push({ url, source: 'prive' });
	}
	addLink(address: string) {
		let url: URL;
		try {
			url = new URL(address.trim());
		} catch {
			throw new Error('ce n’est pas une adresse complète (https://…)');
		}
		if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('l’adresse doit commencer par https://');
		this.content.images.push({ url: url.href, source: 'link' });
	}
	dropImage(i: number) {
		this.#dropped.push(...($state.snapshot(this.content.images.splice(i, 1)) as JournalImage[]));
	}

	async share(shared: boolean) {
		await this.save();
		if (!this.draft) throw new Error('écris d’abord quelque chose');
		await updateDraft(this.draft, { shared });
		await this.j.reload();
	}

	/** Publie, ou enregistre un article déjà publié ; rend son identifiant. */
	async publish(): Promise<string> {
		if (!this.content.body.trim()) throw new Error('le texte est vide');
		clearTimeout(this.#timer);
		await this.#saving?.catch(() => {});
		const { ignored: _, places, suggested, ...values } = $state.snapshot(this.content) as DraftContent;
		values.title = values.title.trim();
		values.body = values.body.trim();
		const id = this.entry?.id ?? (await addArticle(this.j.table.id, this.j.me, values));
		if (this.entry) await updateArticle(id, values);
		this.#closed = true;
		// L'article est en ligne : un lien manqué se refait en le modifiant.
		const known = places.filter((p) => this.j.places.some((r) => r.id === p));
		await Promise.all([
			linkPlaces(id, known.filter((p) => !this.#linked.includes(p)), this.#linked.filter((p) => !places.includes(p))),
			...suggested.map((s) => suggestionEntry(s, id))
		]).catch((e: Error) => complain(`Les lieux de l’article ne sont pas tous reliés : ${e.message}.`));
		this.#forget(this.#dropped);
		// L'article est en ligne : un brouillon resté en trop se supprime à la main.
		if (this.draft) await deleteDraft(this.draft).catch(() => {});
		await this.j.reload();
		return id;
	}
	/** Ferme sans rien publier. Le brouillon reste ; les modifications d'un article publié sont abandonnées. */
	async close() {
		if (!this.entry) await this.save();
		this.#closed = true;
		if (this.entry) {
			const before = new Set(this.entry.images.map((i) => i.url));
			void removeImages([...this.content.images, ...this.#dropped].filter((i) => i.source === 'prive' && !before.has(i.url)).map((i) => i.url));
		}
		await this.j.reload();
	}
	async discard() {
		clearTimeout(this.#timer);
		await this.#saving?.catch(() => {});
		if (this.draft) await deleteDraft(this.draft);
		this.#closed = true;
		void removeImages([...this.content.images, ...this.#dropped].filter((i) => i.source === 'prive').map((i) => i.url));
		await this.j.reload();
	}
}
