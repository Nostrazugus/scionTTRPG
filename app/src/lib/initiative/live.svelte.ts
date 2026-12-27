import { getTrack, saveTrack, watchTrack, type Saved } from '#lib/supabase/initiative.ts';
import type { Track } from './initiative.ts';

/** La piste d'une table, suivie en direct ; le MJ seul la modifie. */
export class LiveTrack {
	track = $state.raw<Track | null>(null);
	error = $state('');
	readonly #table: string;
	readonly #mj: boolean;
	/** Date de la dernière version connue : une annonce en retard ne revient pas dessus. */
	#at = 0;
	#saving = false;
	#dirty = false;
	#started = false;
	#timer: ReturnType<typeof setTimeout> | undefined;

	constructor(tableId: string, mj: boolean) {
		this.#table = tableId;
		this.#mj = mj;
	}
	start(): () => void {
		this.#started = true;
		const stop = watchTrack(this.#table, this.#mj, (s) => this.#receive(s), () => void this.load());
		const onvisible = () => document.visibilityState === 'visible' && void this.load();
		const ononline = () => void this.load();
		void this.load();
		document.addEventListener('visibilitychange', onvisible);
		addEventListener('online', ononline);
		return () => {
			this.#started = false;
			clearTimeout(this.#timer);
			stop();
			document.removeEventListener('visibilitychange', onvisible);
			removeEventListener('online', ononline);
		};
	}
	#receive(s: Saved) {
		if (this.#saving || this.#dirty || s.at <= this.#at) return;
		this.#at = s.at;
		this.track = s.track;
	}
	async load() {
		if (this.#dirty) return void this.#save();
		// Illisible (hors connexion, script pas encore lancé) : on garde ce qu'on a.
		const s = await getTrack(this.#table, this.#mj).catch(() => null);
		if (s) this.#receive(s);
	}
	/** S'affiche tout de suite ; les changements rapprochés partent ensemble, dans l'ordre. */
	set(track: Track | null) {
		this.track = track;
		this.#dirty = true;
		void this.#save();
	}
	async #save() {
		if (this.#saving) return;
		this.#saving = true;
		clearTimeout(this.#timer);
		try {
			while (this.#dirty) {
				this.#dirty = false;
				this.#at = (await saveTrack(this.#table, this.track)).at;
			}
			this.error = '';
		} catch (e) {
			this.#dirty = true;
			this.error = `Les joueurs ne voient pas ce changement : ${(e as Error).message}.`;
			// Sans attendre le prochain geste du MJ.
			if (this.#started) this.#timer = setTimeout(() => void this.#save(), 5000);
		}
		this.#saving = false;
	}
}
