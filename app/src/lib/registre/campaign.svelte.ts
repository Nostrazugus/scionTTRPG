import { AutoSaver } from '#lib/autosave.svelte.ts';
import type { ScionData } from '#lib/data/scion-data.ts';
import type { LiveTrack } from '#lib/initiative/live.svelte.ts';
import { tell, type Track } from '#lib/initiative/initiative.ts';
import { untrack } from 'svelte';
import { getRegistre, listArticles, saveRegistre, type Article } from '#lib/supabase/registre.ts';
import { listReveals, listSuggestions, refuseSuggestion, reveal, takeSuggestion, watchSuggestions, type Reveal, type Suggestion } from '#lib/supabase/journal.ts';
import { Borders, middle, readBorder, shownBorder, writeBorder } from '#lib/ui/border.ts';
import { stale, merged } from '#lib/table/people.ts';
import { onImage, PLAIN_MAP, shownImage, wrapped, type MapStyle } from '#lib/ui/mapStyle.ts';
import { characterMarks, createNpcSheet, getMapStyle, listMembers, listTableCharacters, setCharacterStatus, type Member, type TableCharacter, type TableRow } from '#lib/supabase/tables.ts';
import { listImages, registreFolder, removeImages, uploadImage } from '#lib/supabase/images.ts';
import { keepVersion, listVersions, readVersion } from '#lib/supabase/versions.ts';
import { removing } from '#lib/undoing.svelte.ts';
import { formerPlayer, RANG_LABELS } from '#lib/fiche/types.ts';
import { complain } from '#lib/ui/toasts.svelte.ts';
import { REVEAL_KIND, revealable, seenBy, type Revealable } from './reveal.ts';
import { GroupQuest } from './groupe.svelte.ts';
import { bonds, deeds, describe, playerNotes, privileges, toPj, type Pj } from './pj.ts';
import {
	above, bySession, copyEntity, dateText, fighterName, imagesOf, isComing, keepImages, listOf, MAX_IMAGES, momentumMax, newId, nextName, num, place, plain, prepareRegistre, removeEntity, textOf, titleOf, upcoming, BLANK,
	type Entities, type EntityKind, type Kind, type Lien, type Lieu, type PjNote, type Pnj, type RawRegistre, type Registre, type Seance
} from './registre.ts';
import { initiativeOf, stateOf } from './vie.ts';

export const KINDS: Record<Kind, { one: string; many: string }> = {
	pj: { one: 'PJ', many: 'PJ' },
	pnj: { one: 'PNJ', many: 'PNJ' },
	lieux: { one: 'Lieu', many: 'Lieux' },
	quetes: { one: 'Quête', many: 'Quêtes' },
	seances: { one: 'Séance', many: 'Séances' },
	scenes: { one: 'Scène', many: 'Scènes' }
};
/** Un élément du registre, quel que soit son genre : pour les listes, les liens et la recherche. */
export interface Item {
	kind: Kind;
	id: string;
	title: string;
	sub: string;
	text: string;
	/** « Inconnu des PJ », coché par le MJ. */
	hidden: boolean;
	/** Aucun joueur ne le lit encore dans le Journal. Jamais vrai pour ce qui ne se révèle pas. */
	veiled?: boolean;
	/** Personnages à qui il est réservé dans le Journal. */
	only?: string;
}
/** Un lien vu depuis l'élément affiché. */
export interface Bound {
	item: Item;
	lien: Lien;
}
/** Un PNJ qui attend son initiative. */
export interface Waiting {
	id: string;
	name: string;
	pool: number;
}

/** Regarder les personnages de la table toutes les 10 secondes : seules les fiches nouvelles ou changées sont relues. */
const POLL = 10_000;

/** Tout ce que le registre d'une table affiche et modifie. */
export class Campaign {
	table: TableRow = $state()!;
	readonly editor: AutoSaver<Registre, RawRegistre>;
	readonly me: string;
	members = $state.raw<Member[]>([]);
	characters = $state.raw<TableCharacter[]>([]);
	articles = $state.raw<Article[]>([]);
	/** Ce que les joueurs voient déjà dans le Journal. */
	reveals = $state.raw<Reveal[]>([]);
	/** Le Journal a répondu : sans lui, rien ne dit ce qui est révélé ou non. */
	journalRead = $state(false);
	/** Lieux suggérés par les joueurs, traités ou non. */
	suggestions = $state.raw<Suggestion[]>([]);
	/** Style de la carte des lieux ; rien tant qu'il se lit. */
	mapStyle = $state.raw<MapStyle>();
	/** Le lieu dont « Révéler aux joueurs » doit s'ouvrir tout seul. */
	revealing = $state('');
	lists = $state.raw<ScionData['lists']>({});
	/** Fiches ou Journal illisibles pour l'instant. */
	missing = $state('');
	/** PNJ à faire entrer dans l'initiative. */
	waiting = $state<Waiting[]>([]);
	readonly initiative: LiveTrack;
	/** La quête que montre la Table. */
	readonly group = new GroupQuest(this);
	/** Aller à un onglet, ou à un élément. */
	readonly go: (view: string, id?: string, edit?: boolean) => void;
	/** Ouvrir la fenêtre d'initiative. */
	readonly openInitiative: () => void;
	/** Ouvrir le lanceur de dés, réglé pour un PNJ. */
	readonly openDice: (name: string, pool: number) => void;

	static async open(table: TableRow, me: string, initiative: LiveTrack, go: Campaign['go'], openInitiative: () => void, openDice: Campaign['openDice']): Promise<Campaign> {
		const first = await getRegistre(table.id);
		const c = new Campaign(table, me, first, initiative, go, openInitiative, openDice);
		// Sans le Journal, le registre s'ouvre quand même.
		await Promise.all([c.reload(), c.readReveals().catch(() => {})]);
		await Promise.all([c.readMap(), c.readSuggestions()]);
		return c;
	}
	private constructor(table: TableRow, me: string, first: Awaited<ReturnType<typeof getRegistre>>, initiative: LiveTrack, go: Campaign['go'], openInitiative: () => void, openDice: Campaign['openDice']) {
		this.table = table;
		this.me = me;
		this.initiative = initiative;
		this.go = go;
		this.openInitiative = openInitiative;
		this.openDice = openDice;
		this.editor = new AutoSaver<Registre, RawRegistre>(
			{
				key: `scion-v2-registre:${table.id}`,
				read: () => getRegistre(table.id),
				write: (data, from) => saveRegistre(table.id, data, from),
				prepare: prepareRegistre,
				what: 'ce registre',
				updated: 'Registre mis à jour : il avait changé ailleurs.'
			},
			first,
			() => !this.archived
		);
	}

	get data() {
		return this.editor.data;
	}
	get v2() {
		return this.editor.data.meta.v2;
	}

	/* ---------- Fiches et Journal ---------- */
	/** Fiches, joueurs et Journal, relus tout de suite. */
	async reload() {
		try {
			[this.members, this.characters, this.articles] = await Promise.all([listMembers(this.table.id), listTableCharacters(this.table.id), listArticles(this.table.id)]);
			this.missing = '';
		} catch (e) {
			this.missing = `Fiches des joueurs indisponibles : ${(e as Error).message}.`;
		}
	}
	/** Joueurs et personnages arrivés, partis ou changés. */
	async #look() {
		if (document.visibilityState !== 'visible') return;
		if (!this.journalRead) void this.readReveals().catch(() => {});
		if (this.missing) return this.reload();
		try {
			const [who, marks] = await Promise.all([listMembers(this.table.id), characterMarks(this.table.id)]);
			const changed = stale(this.characters, marks);
			const read = changed.length ? await listTableCharacters(this.table.id, changed) : [];
			if (JSON.stringify(who) !== JSON.stringify(this.members)) this.members = who;
			if (read.length || this.characters.length > marks.length) this.characters = merged(this.characters, marks, read);
		} catch {
			// On regardera de nouveau dans dix secondes.
		}
	}
	/** Le style a pu changer sur un autre appareil ; un réglage fait entre-temps ici l'emporte. */
	async readMap() {
		const before = this.mapStyle;
		const read = await getMapStyle(this.table.id).catch(() => before ?? PLAIN_MAP);
		if (this.mapStyle === before && JSON.stringify(read) !== JSON.stringify(before)) this.mapStyle = read;
	}
	async readReveals() {
		this.reveals = await listReveals(this.table.id);
		this.journalRead = true;
	}
	/** Au mieux : sans le Journal, le registre continue. */
	readSuggestions = async () => {
		this.suggestions = await listSuggestions(this.table.id).catch(() => this.suggestions);
		// L'article qui en parle vient d'être publié.
		if (this.suggested.some((s) => s.entry_id && !this.articles.some((a) => a.id === s.entry_id))) await this.reload();
	};
	/** Celles qui attendent une décision, la plus ancienne d'abord. Un lieu supprimé depuis la remet en attente. */
	readonly suggested = $derived(this.suggestions.filter((s) => s.status === 'attente' && !(s.place && this.get('lieux', s.place.source))).toReversed());
	/** La suggestion devient un lieu du registre, encore inconnu des joueurs. */
	async accept(s: Suggestion, reveal: boolean) {
		const id = newId('lieux');
		await takeSuggestion(s.id, id);
		this.revealing = reveal ? id : '';
		const at = s.lat !== null && { lat: s.lat, lng: s.lng! };
		// Sa frontière devient celle du lieu, et passe après celles que le MJ avait déjà tracées.
		const border = readBorder(s.border);
		this.add('lieux', { id, nom: s.name, description: s.words, cache: true, ...(at && this.at(at)), ...(at && border && { [onImage(at) ? 'planContour' : 'contour']: writeBorder({ ...border, n: Date.now(), cede: [] }) }) }, false);
		await this.readSuggestions();
	}
	async refuse(s: Suggestion) {
		await refuseSuggestion(s.id);
		await this.readSuggestions();
	}
	/** À appeler dans un $effect. */
	follow(): () => void {
		const back = () => {
			if (document.visibilityState !== 'visible') return;
			void this.reload();
			// Retiré ou publié depuis le Journal, dans un autre onglet.
			void this.readReveals().catch(() => {});
			void this.readSuggestions();
			void this.readMap();
			void this.editor.refresh();
			if (this.group.id) void this.group.push();
		};
		const timer = setInterval(() => void this.#look(), POLL);
		const stop = watchSuggestions(this.table.id, () => void this.readSuggestions());
		document.addEventListener('visibilitychange', back);
		addEventListener('online', back);
		return () => {
			clearInterval(timer);
			stop();
			document.removeEventListener('visibilitychange', back);
			removeEventListener('online', back);
		};
	}
	nameOf = (id: string) => this.members.find((m) => m.user_id === id)?.display_name ?? 'Joueur parti';

	readonly sheets: Pj[] = $derived(this.characters.map((c) => toPj(c, formerPlayer(c) || this.nameOf(c.owner_id))));
	readonly mySheets: Pj[] = $derived(this.sheets.filter((p) => p.owner === this.me));
	/** Fiches du MJ qui servent de feuille à un PNJ : ce ne sont pas des PJ. Confiée à un joueur, une fiche redevient celle d'un PJ. */
	readonly #npcSheets = $derived(new Set(this.mySheets.filter((s) => this.data.pnj.some((p) => p.fiche === s.id)).map((s) => s.id)));
	readonly pjs: Pj[] = $derived(this.sheets.filter((p) => p.row.status !== 'pnj' && !this.#npcSheets.has(p.id)));
	readonly active: Pj[] = $derived(this.pjs.filter((p) => (p.row.status ?? 'actif') === 'actif'));
	readonly momentumMax = $derived(momentumMax(this.active.length));
	readonly archived = $derived(!!this.table.archived);

	/* ---------- Éléments ---------- */
	readonly #shown = $derived(new Map(this.reveals.map((r) => [`${r.kind}:${r.source}`, r])));
	/** Ce que le Journal montre déjà de cet élément. */
	revealOf = (kind: Revealable, id: string) => this.#shown.get(`${REVEAL_KIND[kind]}:${id}`);
	#exposure(kind: EntityKind, id: string): Pick<Item, 'veiled' | 'only'> {
		if (!this.journalRead || !(kind in REVEAL_KIND)) return {};
		const r = this.revealOf(kind as Revealable, id);
		// Fiches illisibles : on ne sait pas qui est encore là.
		if (r && this.missing) return {};
		const who = seenBy(r, this.pjs);
		return who === 'tous' ? {} : { veiled: !who.length, only: who.map((p) => p.name).join(', ') };
	}
	readonly items: Item[] = $derived.by(() => {
		const d = this.data;
		const entity = <K extends EntityKind>(kind: K, sub: (e: Entities[K]) => (string | false)[], more: (e: Entities[K]) => string = () => '') =>
			listOf(d, kind).map((e): Item => ({ kind, id: e.id, title: titleOf(kind, e), sub: sub(e).filter(Boolean).join(' · '), text: textOf(e) + more(e), hidden: e.cache, ...this.#exposure(kind, e.id) }));
		return [
			...this.pjs.map((p): Item => ({ kind: 'pj', id: p.id, title: p.name, sub: [RANG_LABELS[p.sheet.rangTier ?? ''], p.player].filter(Boolean).join(' · '), text: this.#pjText(p), hidden: false })),
			...entity('pnj', (e) => [e.type !== 'À préciser' && e.type, e.attitude !== 'Inconnue' && e.attitude, (e.etat === 'Décédé' || e.etat === 'Disparu') && e.etat]),
			// Chercher une ville trouve aussi ce qu'elle contient.
			...entity('lieux', (e) => [e.type, this.get('lieux', e.dans)?.nom || e.zone], (e) => above(d.lieux, e.id).map((x) => ` ${plain(x.nom)}`).join('')),
			...entity('quetes', (e) => [e.type, e.statut, d.meta.v2.groupe?.quete === e.id && 'sur la Table']),
			...entity('seances', (e) => [dateText(e.date), isComing(e) && 'à venir']),
			...entity('scenes', (e) => {
				const s = d.seances.find((x) => x.scenes?.includes(e.id));
				return [s ? (s.numero ? `Séance ${s.numero}` : titleOf('seances', s)) : 'Sans séance', e.faite ? 'déroulée' : 'à venir'];
			})
		];
	});
	#pjText(p: Pj) {
		const n = this.data.pjNotes[p.id];
		const s = p.sheet;
		return textOf([p.player, describe(p), deeds(s).map((x) => x.text), privileges(s).map((x) => x.name), playerNotes(s), s.vocations.map((v) => v.name), s.spheres.map((v) => String((v as { name?: string }).name ?? '')), n ?? []]);
	}
	readonly #byId = $derived(new Map(this.items.map((i) => [i.id, i])));
	readonly #byName = $derived(new Map(this.items.toReversed().map((i) => [plain(i.title), i])));
	item = (id: string) => this.#byId.get(id);
	named = (name: string) => this.#byName.get(plain(name));
	get<K extends EntityKind>(kind: K, id: string): Entities[K] | undefined {
		return listOf(this.data, kind).find((e) => e.id === id);
	}
	of = (kind: Kind) => this.items.filter((i) => i.kind === kind);

	/* ---------- Places sur la carte ---------- */
	/** La table montre l'image du MJ, pas la carte du monde. */
	readonly onImage = $derived(!!shownImage(this.mapStyle));
	/** Où est ce lieu sur la carte que la table montre. */
	placeOf(l: Lieu) {
		if (this.onImage) return place({ lat: l.planLat, lng: l.planLng });
		const at = place(l);
		return at && wrapped(at);
	}
	/** Ce qu'il faut écrire dans un lieu pour l'y placer, ou l'en retirer. Sa place sur l'autre carte ne change pas. */
	at(spot: { lat: number; lng: number } | null): Partial<Lieu> {
		const [lat, lng] = spot ? [spot.lat.toFixed(6), spot.lng.toFixed(6)] : ['', ''];
		const plan = spot ? onImage(spot) : this.onImage;
		// Retiré de la carte, il n'y garde pas de frontière.
		return { ...(plan ? { planLat: lat, planLng: lng } : { lat, lng }), ...(!spot && { [plan ? 'planContour' : 'contour']: '' }) };
	}
	/** Sa frontière sur la carte que la table montre. */
	contourOf = (l: Lieu) => (this.onImage ? l.planContour : l.contour);
	/** L'écrit, ou l'efface. Un lieu sans place se pose au milieu. */
	setContour(id: string, text: string | null) {
		const l = this.get('lieux', id);
		if (!l) return;
		const b = readBorder(text);
		if (b && !this.placeOf(l)) {
			const [lat, lng] = middle(b);
			Object.assign(l, this.at({ lat, lng }));
		}
		l[this.onImage ? 'planContour' : 'contour'] = b ? text! : '';
	}
	/** Toutes les frontières de cette carte. */
	readonly borders = $derived(new Borders(this.data.lieux.map((l) => ({ id: l.id, text: this.contourOf(l) })), new Map(this.data.lieux.map((l) => [l.id, l.dans]))));
	/** Les lieux que toute la table connaît. */
	readonly #common = $derived(new Set(this.reveals.filter((r) => r.kind === 'lieu' && r.everyone).map((r) => r.source)));
	/** Ce que les joueurs reçoivent de sa frontière : aucun voisin qu'ils ne connaissent pas n'y est cité. */
	contourToShow(l: Lieu): string | null {
		const b = readBorder(this.contourOf(l));
		return b && shownBorder(b, (id) => this.#common.has(id));
	}
	/** Ce que le Journal devrait montrer d'un lieu révélé, s'il a changé de place, de parent ou de frontière depuis. */
	#late(r: Reveal): Pick<Reveal, 'lat' | 'lng' | 'subtitle' | 'border'> | undefined {
		const l = r.kind === 'lieu' && this.get('lieux', r.source);
		// Réservé à des personnages partis : rien à qui l'envoyer.
		if (!l || (!r.everyone && !r.targets.length)) return;
		const at = r.lat !== null && this.placeOf(l);
		const spot = at && this.moved(r, at) ? at : { lat: r.lat, lng: r.lng };
		// Le parent n'est nommé que si toute la table le connaît déjà, et si le MJ montre cette ligne.
		const parent = this.get('lieux', l.dans);
		const known = !!parent && !parent.cache && this.#common.has(parent.id);
		const subtitle = r.subtitle && known ? revealable('lieux', l, parent).line.text.slice(0, 500) : r.subtitle;
		// Une frontière que le MJ n'a pas montrée ne part jamais d'ici.
		const border = r.border && at ? this.contourToShow(l) : r.border;
		if (spot.lat !== r.lat || spot.lng !== r.lng || subtitle !== r.subtitle || border !== r.border) return { lat: spot.lat, lng: spot.lng, subtitle, border };
	}
	/** Lieux révélés que le Journal montre encore à leur ancienne place, dans leur ancien parent ou avec leur ancienne frontière. */
	readonly outdated: Reveal[] = $derived(this.reveals.filter((r) => this.#late(r)));
	moved = (r: Reveal, at: { lat: number; lng: number }) => Math.abs(r.lat! - at.lat) > 1e-6 || Math.abs(r.lng! - at.lng) > 1e-6;
	/** Les joueurs voient ces lieux là où ils sont aujourd'hui. Rien d'autre ne change dans le Journal. */
	async refreshPlaces() {
		await this.readReveals();
		try {
			for (const r of this.outdated) await reveal(this.table.id, { ...r, ...this.#late(r), characters: r.everyone ? [] : r.targets.map((t) => t.character_id) });
		} finally {
			await this.readReveals().catch(() => {});
		}
	}

	/** Notes du MJ sur un PJ : rien n'est écrit tant qu'elles sont vides. */
	pjNote(id: string): PjNote {
		return this.data.pjNotes[id] ?? { tags: [], liens: [], notes: '', secrets: '', pistes: '' };
	}
	writePjNote(id: string, patch: Partial<PjNote>) {
		this.data.pjNotes[id] = { ...this.pjNote(id), ...patch };
	}
	liensOf(id: string): Lien[] {
		const i = this.item(id);
		if (!i) return [];
		return i.kind === 'pj' ? this.pjNote(id).liens : (this.get(i.kind, id)?.liens ?? []);
	}
	setLiens(id: string, liens: Lien[]) {
		const i = this.item(id);
		if (i?.kind === 'pj') this.writePjNote(id, { liens });
		else if (i) this.get(i.kind, id)!.liens = liens;
	}
	/** Liens qui partent de l'élément, et ceux qui y mènent. */
	bounds(id: string): { out: Bound[]; back: Bound[] } {
		const out = this.liensOf(id).flatMap((lien) => {
			const item = this.item(lien.id);
			return item ? [{ item, lien }] : [];
		});
		const back = this.items.flatMap((item) => (item.id === id ? [] : this.liensOf(item.id).filter((l) => l.id === id).map((lien) => ({ item, lien }))));
		return { out, back };
	}
	/** Ce que les fiches des joueurs disent de quelqu'un, d'après son nom. */
	bondsTo(name: string) {
		const key = plain(name);
		return this.pjs.flatMap((p) => bonds(p.sheet).filter((b) => plain(b.name) === key).map((bond) => ({ pj: p, bond })));
	}

	/* ---------- Créer, copier, supprimer ---------- */
	add<K extends EntityKind>(kind: K, more: Partial<Entities[K]> = {}, edit = true): string {
		const e = { ...BLANK[kind](), ...more };
		listOf(this.data, kind).push(e);
		this.go(kind, e.id, edit);
		return e.id;
	}
	/** Le PNJ dont cette fiche est la feuille ; créé s'il n'existe pas encore. */
	async npcOf(sheetId: string) {
		const s = this.mySheets.find((x) => x.id === sheetId);
		if (!s || this.archived) return;
		const known = this.data.pnj.find((p) => p.fiche === s.id);
		if (known) return this.go('pnj', known.id);
		this.add('pnj', { nom: s.name, fiche: s.id, type: 'Scion', pantheon: s.sheet.pantheon }, false);
		if (s.row.status === 'pnj') return;
		try {
			await setCharacterStatus(s.id, 'pnj');
			await this.reload();
		} catch (e) {
			complain(`Le PNJ est créé, mais sa fiche garde son statut : ${(e as Error).message}.`);
		}
	}
	/** Une fiche complète, comme celle d'un joueur, pour ce PNJ ou pour un nouveau ; rend son identifiant. */
	async giveSheet(name: string, npc?: Pnj): Promise<string> {
		const { id } = await createNpcSheet(this.table.id, this.me, name.trim() || 'Nouveau PNJ', npc?.pantheon ?? '');
		if (npc) npc.fiche = id;
		else this.add('pnj', { nom: name.trim() || 'Nouveau PNJ', fiche: id, type: 'Scion' }, false);
		await this.reload();
		// La fiche s'ouvre à la place du registre : le lien doit déjà être enregistré.
		await this.saved();
		return id;
	}
	addSession() {
		const numero = String(this.data.seances.reduce((n, s) => Math.max(n, Math.floor(num(s.numero))), 0) + 1);
		const solo = Object.fromEntries(this.active.map((p) => [p.id, { p: true }]));
		this.add('seances', { numero, xp: { solo, groupe: BLANK.seances().xp.groupe } });
	}
	copy(kind: 'pnj' | 'lieux' | 'scenes', id: string, variant = false) {
		const e = $state.snapshot(this.get(kind, id)) as Entities[typeof kind];
		const name = titleOf(kind, e);
		const made = copyEntity(e, kind, variant ? `${name} (variante)` : nextName(name, this.of(kind).map((i) => i.title)));
		const list = listOf(this.data, kind);
		list.splice(list.findIndex((x) => x.id === id) + 1, 0, made as never);
		this.go(kind, made.id, variant);
		return made.id;
	}
	remove(kind: EntityKind, id: string) {
		this.go(kind);
		const e = this.get(kind, id);
		const images = e && 'images' in e ? (e.images ?? []) : [];
		// Les images ne partent qu'une fois la suppression définitive.
		removing(this.editor, e ? titleOf(kind, e as never) : KINDS[kind].one, () => removeEntity(this.data, kind, id), () => this.#forget(images));
	}

	/* ---------- Images ---------- */
	/** Au moins un portrait : les autres montrent alors leur initiale, pour rester alignés. */
	readonly pictured = $derived(this.data.pnj.some((p) => p.images?.length) || this.sheets.some((s) => s.sheet.portrait));
	/** Portrait d'un personnage, ou image principale d'un lieu. */
	portrait(id: string): string | undefined {
		const e = this.get('pnj', id) ?? this.get('lieux', id);
		const sheet = e ? 'fiche' in e && e.fiche : id;
		return e?.images?.[0] ?? (this.sheets.find((s) => s.id === sheet)?.sheet.portrait || undefined);
	}
	async addImage(kind: 'pnj' | 'lieux', id: string, file: File) {
		const path = await uploadImage(registreFolder(this.table.id), file);
		// Entre-temps, l'élément a pu disparaître ou se remplir.
		const e = this.get(kind, id);
		if (e && (e.images?.length ?? 0) < MAX_IMAGES) e.images = [...(e.images ?? []), path];
		else await removeImages([path]);
	}
	dropImage(kind: 'pnj' | 'lieux', id: string, path: string) {
		const e = this.get(kind, id);
		if (e) e.images = e.images?.filter((x) => x !== path);
		this.#forget([path]);
	}
	/** Une copie peut encore montrer la même image : son fichier reste. */
	#forget(paths: string[]) {
		const used = new Set(imagesOf(this.data));
		void removeImages(paths.filter((p) => !used.has(p)));
	}

	/* ---------- Versions ---------- */
	/** Attend que l'écran et la base soient d'accord. */
	async saved() {
		for (let i = 0; i < 20; i++) {
			await this.editor.save();
			if (!this.editor.unsaved) return;
			if (this.editor.status !== 'pending') break;
			await new Promise((r) => setTimeout(r, 250));
		}
		throw new Error('tes dernières modifications ne sont pas encore enregistrées');
	}
	/** Le registre redevient cette version ; celui d'avant est gardé d'abord. */
	async restore(id: string) {
		await this.saved();
		const data = prepareRegistre(await readVersion(id));
		const files = await listImages(registreFolder(this.table.id)).catch(() => null);
		if (files) keepImages(data, (p) => files.includes(p));
		await keepVersion(this.table.id, 'retour');
		this.editor.data = data;
	}
	/** Garde le registre au lancement d'une séance, une fois par soirée. */
	async #keepSession() {
		if (!this.session) return;
		const label = titleOf('seances', this.session);
		try {
			await this.saved();
			const kept = await listVersions(this.table.id);
			if (kept.some((v) => v.kind === 'seance' && v.label === label && Date.now() - Date.parse(v.created_at) < 12 * 3_600_000)) return;
			await keepVersion(this.table.id, 'seance', label);
		} catch {
			// La partie continue ; l'onglet Outils dit pourquoi les versions manquent.
		}
	}
	/** Ouvre une scène dans « Jouer ». */
	play(scene: string) {
		if (!this.archived) void this.#keepSession();
		this.v2.scene = scene;
	}

	/* ---------- En séance ---------- */
	readonly sessions: Seance[] = $derived([...this.data.seances].sort(bySession));
	/** Celle que le MJ a ouverte ; sinon celle du jour, la prochaine, ou la dernière. */
	readonly session: Seance | undefined = $derived(this.data.seances.find((s) => s.id === this.v2.seance) ?? upcoming(this.sessions));

	spend(delta: number) {
		const pools = this.data.pools;
		const next = Math.max(0, pools.tension + delta);
		if (next < pools.tension && this.initiative.track) this.v2.depensee += pools.tension - next;
		pools.tension = next;
	}
	setTrack(t: Track | null) {
		if (!this.initiative.track || !t) this.v2.depensee = 0;
		this.initiative.set(t);
	}
	/** L'état de chaque PNJ en un mot ; vide s'il n'a pas de cases. */
	readonly states: Map<string, string> = $derived(new Map(this.data.pnj.map((p) => [p.id, stateOf(p)])));
	/** Dans un $effect : le mot que les joueurs lisent suit les blessures cochées. */
	followStates() {
		const now = this.states;
		const before = this.#told;
		this.#told = now;
		untrack(() => {
			const t = this.initiative.track;
			if (!t || !before || this.archived) return;
			// Seulement ce qui vient de changer ici : un registre ouvert ailleurs, pas encore à jour, ne remet pas l'ancien mot.
			const late = t.fighters.filter((f) => f.state !== undefined && now.has(f.id) && now.get(f.id) !== before.get(f.id) && now.get(f.id) !== f.state);
			if (late.length) this.setTrack(tell(t, new Map(late.map((f) => [f.id, now.get(f.id)!]))));
		});
	}
	#told: Map<string, string> | undefined;
	/** Ces PNJ attendent leur initiative dans la fenêtre du combat. */
	enter(npcs: Pnj[]) {
		const known = new Set([...this.waiting.map((w) => w.id), ...(this.initiative.track?.fighters ?? []).map((f) => f.id)]);
		this.waiting.push(...npcs.filter((p) => !known.has(p.id)).map((p) => ({ id: p.id, name: fighterName(p), pool: Math.max(0, Math.floor(num(initiativeOf(p)))) })));
		this.openInitiative();
	}
}
