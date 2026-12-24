import { supabase } from '#lib/supabase/client.ts';
import { complain } from '#lib/ui/toasts.svelte.ts';
import { keepStyle } from './style.ts';
import { DEFAULT_THEME, LEGACY_THEME_MAP, LETTER, getTheme, type ThemeId } from './themes.ts';

const STORAGE_KEY = 'scion:theme';
const LEGACY_KEY = 'scionFiche:theme';

function readSaved(): ThemeId {
	try {
		const saved = localStorage.getItem(STORAGE_KEY);
		if (saved) return getTheme(saved).id;
		// Premier passage sur la nouvelle version : on reprend le thème choisi sur l'ancien site.
		const legacy = localStorage.getItem(LEGACY_KEY);
		if (legacy && LEGACY_THEME_MAP[legacy]) return LEGACY_THEME_MAP[legacy];
	} catch {
		/* stockage indisponible (navigation privée) : thème par défaut */
	}
	return DEFAULT_THEME;
}

/** Nom du réglage dans le compte. */
const ACCOUNT_KEY = 'scion_theme';

/** Thème du joueur, gardé sur son compte et dans le navigateur, appliqué à toute la page. */
class ThemeState {
	current = $state<ThemeId>(DEFAULT_THEME);

	#account = '';
	/** Choisi depuis l'ouverture de la page : ce choix l'emporte sur celui du compte. */
	#chosen = false;
	#timer: ReturnType<typeof setTimeout> | undefined;

	init() {
		this.set(readSaved());
	}

	/** À la connexion : le thème du compte, relu en ligne ; sinon celui de cet appareil y est rangé. */
	async follow(userId: string) {
		this.#account = userId;
		if (!userId) return;
		const { data } = await supabase.auth.getUser();
		if (data.user?.id !== userId || this.#account !== userId || this.#chosen) return;
		const saved: unknown = data.user.user_metadata[ACCOUNT_KEY];
		if (typeof saved !== 'string') {
			if (this.current !== DEFAULT_THEME) this.#save();
		} else if (saved !== this.current) {
			this.set(getTheme(saved).id);
			this.#keepHere();
		}
	}

	/** Choix du joueur. */
	choose(id: ThemeId) {
		this.#chosen = true;
		this.set(id);
		this.#keepHere();
		clearTimeout(this.#timer);
		// On essaie souvent plusieurs thèmes de suite : seul le dernier part.
		if (this.#account) this.#timer = setTimeout(() => this.#save(), 800);
	}
	#save() {
		supabase.auth.updateUser({ data: { [ACCOUNT_KEY]: this.current } }).then(({ error }) => {
			if (error) complain('Thème gardé sur cet appareil, mais pas sur ton compte. Réessaie avec du réseau.');
		});
	}
	#keepHere() {
		try {
			localStorage.setItem(STORAGE_KEY, this.current);
		} catch {
			/* sans conséquence : le choix vaut pour cette visite */
		}
	}

	set(id: ThemeId) {
		const theme = getTheme(id);
		this.current = theme.id;
		const root = document.documentElement;
		for (const [key, value] of Object.entries(theme.colors)) root.style.setProperty(`--${key}`, value);
		root.style.setProperty('--disp', theme.display);
		root.style.setProperty('--read', theme.reading);
		root.style.colorScheme = theme.light ? 'light' : 'dark';
		root.dataset.theme = theme.id;
		document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.colors.panel);
		keepStyle();
		loadDisplayFont(theme.fontFamilyParam);
		if (theme.reading === LETTER[0]) loadLetterFont();
	}
}

const loadedFonts = new Set<string>();
/** Chargée seulement quand un texte s'en sert. */
export const loadLetterFont = () => loadDisplayFont(LETTER[1]);
function loadDisplayFont(param: string) {
	if (loadedFonts.has(param)) return;
	loadedFonts.add(param);
	const link = document.createElement('link');
	link.rel = 'stylesheet';
	link.href = `https://fonts.googleapis.com/css2?family=${param}&display=swap`;
	document.head.appendChild(link);
}

export const theme = new ThemeState();
