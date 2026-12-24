/** Installer Scion sur l'écran d'accueil du téléphone : icône et plein écran. */
interface InstallPrompt extends Event {
	prompt(): Promise<unknown>;
}
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

class Install {
	#ask = $state.raw<InstallPrompt | null>(null);
	/** iPhone et iPad : le navigateur ne le propose pas, il faut passer par son bouton Partager. */
	readonly byHand = /iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone();

	constructor() {
		addEventListener('beforeinstallprompt', (e) => {
			e.preventDefault();
			this.#ask = e as InstallPrompt;
		});
		addEventListener('appinstalled', () => (this.#ask = null));
	}
	get ready() {
		return !!this.#ask;
	}
	async run() {
		const ask = this.#ask;
		this.#ask = null;
		await ask?.prompt();
	}
}
export const install = new Install();
