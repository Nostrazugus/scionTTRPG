/** Relu par app.html avant le premier affichage : la page naît dans le bon thème et à la bonne taille. */
export function keepStyle() {
	try {
		localStorage.setItem('scion:style', document.documentElement.style.cssText);
	} catch {
		/* stockage indisponible : la prochaine visite commencera dans le thème par défaut */
	}
}
