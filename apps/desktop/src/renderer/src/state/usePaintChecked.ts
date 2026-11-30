import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useEffect, useRef } from "react";
import type { ItemKey, ItemListStore } from "./ItemListStore.js";

/** How close to an edge of the list, in pixels, the pointer has to be held for it to scroll. */
const EDGE = 40;
/** The fastest the list scrolls under a held pointer, in pixels a millisecond. */
const MAX_SPEED = 0.9;
/** How far the pointer has to travel toward an edge before that edge may scroll. */
const ARM_DISTANCE = 4;

/**
 * Painting: a press on a row's checkbox cell ticks or unticks that row, and dragging down the
 * column gives every row crossed the same state. Returns the handler for the press.
 *
 * The rows are virtualized and the list scrolls under a held pointer, so nothing here relies on a
 * row hearing the pointer enter it. The pointer is sampled instead, on every move and every
 * scrolled frame, and the rows between two samples in the column are filled in over the visible
 * order, which covers the ones a fast drag skipped and the ones never drawn.
 */
export function usePaintChecked(
	store: ItemListStore,
	scroller: React.RefObject<HTMLElement | null>,
): (event: React.PointerEvent, key: ItemKey) => void {
	const stop = useRef<(() => void) | null>(null);
	useEffect(() => () => stop.current?.(), []);

	return useStableCallback((event: React.PointerEvent, key: ItemKey): void => {
		if (event.button !== 0) {
			return;
		}
		stop.current?.();

		if (event.shiftKey) {
			// A range, measured from the last box touched and carrying the state this box is given.
			const anchor = store.state.lastToggled;
			if (anchor !== null && anchor !== key) {
				store.setRangeChecked(anchor, key, !store.select("isChecked", key));
				return;
			}
		}
		store.toggleChecked(key);

		const ticked = store.select("isChecked", key);
		const pointerId = event.pointerId;
		const startY = event.clientY;
		let x = event.clientX;
		let y = startY;
		// The last row painted while the pointer has stayed in the column; a range is filled from it.
		let last: ItemKey | null = key;
		// An edge scrolls only once the pointer has moved toward it, or a press on the first row
		// on show, which already sits in the edge, would send the list running.
		let towardTop = false;
		let towardBottom = false;
		let frame = 0;
		let previous: number | null = null;

		/** Where the rows show: the scroller without the sticky header and the scrollbar. */
		const viewport = (element: HTMLElement): { top: number; bottom: number } => {
			const rect = element.getBoundingClientRect();
			const top = rect.top + element.clientTop;
			return {
				top: top + (element.querySelector("thead")?.offsetHeight ?? 0),
				bottom: top + element.clientHeight,
			};
		};

		const sample = (): void => {
			const element = scroller.current;
			const column = element?.querySelector("th.table-check")?.getBoundingClientRect();
			if (!element || !column || x < column.left || x > column.right) {
				// Out of the column: what is crossed on the way back in was not painted over.
				last = null;
				return;
			}
			// A pointer held past the end of the list still paints the rows scrolling past its edge.
			const { top, bottom } = viewport(element);
			const clamped = Math.min(Math.max(y, top + 1), bottom - 1);
			const hit =
				document.elementFromPoint(x, clamped)?.closest<HTMLElement>("tr[data-key]")?.dataset[
					"key"
				] ?? null;
			if (hit === null || hit === last) {
				return;
			}
			store.setRangeChecked(last ?? hit, hit, ticked);
			last = hit;
		};

		const tick = (now: number): void => {
			frame = requestAnimationFrame(tick);
			const elapsed = previous === null ? 0 : now - previous;
			previous = now;
			const element = scroller.current;
			if (!element) {
				return;
			}
			const { top, bottom } = viewport(element);
			let depth = 0;
			if (towardTop && y < top + EDGE) {
				depth = y - (top + EDGE);
			} else if (towardBottom && y > bottom - EDGE) {
				depth = y - (bottom - EDGE);
			}
			if (depth === 0) {
				return;
			}
			const speed = Math.max(-1, Math.min(1, depth / EDGE)) * MAX_SPEED;
			const before = element.scrollTop;
			element.scrollTop = before + speed * elapsed;
			if (element.scrollTop !== before) {
				sample();
			}
		};

		const onMove = (moved: PointerEvent): void => {
			if (moved.pointerId !== pointerId) {
				return;
			}
			x = moved.clientX;
			y = moved.clientY;
			towardTop ||= y < startY - ARM_DISTANCE;
			towardBottom ||= y > startY + ARM_DISTANCE;
			sample();
		};
		const onEnd = (ended: Event): void => {
			if (ended instanceof PointerEvent) {
				if (ended.pointerId !== pointerId) {
					return;
				}
				// The release is a sample too: a quick flick can end without a move at its last spot.
				if (ended.type === "pointerup") {
					onMove(ended);
				}
			}
			stop.current?.();
		};

		window.addEventListener("pointermove", onMove);
		window.addEventListener("pointerup", onEnd);
		window.addEventListener("pointercancel", onEnd);
		window.addEventListener("blur", onEnd);
		frame = requestAnimationFrame(tick);
		stop.current = () => {
			stop.current = null;
			cancelAnimationFrame(frame);
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerup", onEnd);
			window.removeEventListener("pointercancel", onEnd);
			window.removeEventListener("blur", onEnd);
		};
	});
}
