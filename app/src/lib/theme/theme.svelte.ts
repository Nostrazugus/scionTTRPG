import { DEFAULT_THEME, LEGACY_THEME_MAP, getTheme, type ThemeId } from './themes.ts';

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

/** Thème du joueur, gardé dans le navigateur, appliqué à toute la page. */
class ThemeState {
	current = $state<ThemeId>(DEFAULT_THEME);

	init() {
		this.set(readSaved(), false);
	}

	set(id: ThemeId, persist = true) {
		const theme = getTheme(id);
		this.current = theme.id;
		const root = document.documentElement;
		for (const [key, value] of Object.entries(theme.colors)) root.style.setProperty(`--${key}`, value);
		root.style.setProperty('--disp', theme.display);
		root.style.colorScheme = theme.light ? 'light' : 'dark';
		root.dataset.theme = theme.id;
		loadDisplayFont(theme.fontFamilyParam);
		if (persist) {
			try {
				localStorage.setItem(STORAGE_KEY, theme.id);
			} catch {
				/* sans conséquence : le choix vaut pour cette visite */
			}
		}
	}
}

const loadedFonts = new Set<string>();
function loadDisplayFont(param: string) {
	if (loadedFonts.has(param)) return;
	loadedFonts.add(param);
	const link = document.createElement('link');
	link.rel = 'stylesheet';
	link.href = `https://fonts.googleapis.com/css2?family=${param}&display=swap`;
	document.head.appendChild(link);
}

export const theme = new ThemeState();
