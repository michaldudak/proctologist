import { useRef, useState } from "react";
import { Tooltip } from "./Tooltip.js";

interface ClippedTextProps {
	className?: string;
	/** What the tooltip says: the whole of what the children show part of. */
	full: React.ReactNode;
	children: React.ReactNode;
}

/**
 * One line of text that says the rest of itself in a tooltip when it has been cut short, and says
 * nothing when it has not: a tooltip repeating what is already in full view is only in the way.
 * Whether it is cut is asked when the tooltip is about to open rather than tracked, since it
 * changes with every resize and nothing needs the answer in between.
 */
export function ClippedText({ className, full, children }: ClippedTextProps): React.JSX.Element {
	const text = useRef<HTMLSpanElement>(null);
	const [open, setOpen] = useState(false);

	return (
		<Tooltip
			// One element, because Kumo's popup is a column: loose children would each get a line.
			content={<span className="clipped-text-full">{full}</span>}
			open={open}
			onOpenChange={(next) => {
				const node = text.current;
				setOpen(next && node !== null && node.scrollWidth > node.clientWidth);
			}}
			render={<span ref={text} className={className} />}
		>
			{children}
		</Tooltip>
	);
}
