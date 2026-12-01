import { useLayoutEffect, useState } from "react";

/**
 * Whether an element is at least so many rem wide, kept current as it is resized. It answers yes
 * or no rather than handing back the width, so a panel being dragged redraws its neighbour when the
 * answer flips and not on every pixel of the way there.
 */
export function useFits(element: React.RefObject<HTMLElement | null>, rem: number): boolean {
	const [fits, setFits] = useState(false);

	// A layout effect, so the first answer is in before anything is painted on a guess.
	useLayoutEffect(() => {
		const node = element.current;
		if (node === null) {
			return;
		}
		const measure = (): void => {
			const remSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
			setFits(node.clientWidth >= rem * remSize);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(node);
		return () => {
			observer.disconnect();
		};
	}, [element, rem]);

	return fits;
}
