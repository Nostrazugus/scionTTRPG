/**
 * Donne à un élément la hauteur qui lui reste jusqu'au bas de l'écran (`--room`), à mesure que la page défile :
 * une longue liste peut ainsi défiler à part, sans jamais dépasser.
 */
export function fill(el: HTMLElement) {
	const measure = () => el.style.setProperty('--room', `${Math.round(innerHeight - Math.max(0, el.getBoundingClientRect().top))}px`);
	const sizes = new ResizeObserver(measure);
	sizes.observe(document.body);
	addEventListener('scroll', measure, { passive: true });
	addEventListener('resize', measure);
	return () => {
		sizes.disconnect();
		removeEventListener('scroll', measure);
		removeEventListener('resize', measure);
	};
}
