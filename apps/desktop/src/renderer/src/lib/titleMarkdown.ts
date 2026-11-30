/**
 * The Markdown a title can carry. A title is one line, so only what reads inline counts: code in
 * backticks, bold, italics, strikethrough and GitHub's emoji shortcodes. Everything else (links,
 * images, HTML) stays as the text it was typed as.
 */

import { nameToEmoji } from "gemoji";

export type TitleNode =
	| string
	| { readonly kind: "code"; readonly text: string }
	| { readonly kind: "strong" | "em" | "del"; readonly children: readonly TitleNode[] };

const ESCAPABLE = /[!-/:-@[-`{-~]/;
const WORD = /[\p{L}\p{N}]/u;
const SPACE = /\s/;
const SHORTCODE = /:([a-z0-9_+-]+):/y;

/** Parses a title into text, code spans and emphasis, nested as written, with shortcodes as their emoji. */
export function parseTitle(title: string): TitleNode[] {
	const nodes: TitleNode[] = [];
	let text = "";

	const flush = (): void => {
		if (text !== "") {
			nodes.push(text);
			text = "";
		}
	};

	let index = 0;
	let shortcodeEnd = -1;
	while (index < title.length) {
		const char = title.charAt(index);

		if (char === "\\" && ESCAPABLE.test(title.charAt(index + 1))) {
			text += title.charAt(index + 1);
			index += 2;
			continue;
		}

		if (char === "`") {
			const span = codeSpanAt(title, index);
			if (span) {
				flush();
				nodes.push({ kind: "code", text: span.text });
				index = span.end;
			} else {
				const length = runLength(title, index);
				text += title.slice(index, index + length);
				index += length;
			}
			continue;
		}

		// A shortcode stands apart from the text before it, or follows another one: the colons in
		// `10:30:45` and `std::x::y` are punctuation.
		const before = title.charAt(index - 1);
		if (char === ":" && (index === shortcodeEnd || !(before === ":" || WORD.test(before)))) {
			SHORTCODE.lastIndex = index;
			const name = SHORTCODE.exec(title)?.[1];
			// GitHub's own pictures (:octocat:) have no character to stand for them, so they stay as typed.
			if (name !== undefined && Object.hasOwn(nameToEmoji, name)) {
				text += nameToEmoji[name];
				index += name.length + 2;
				shortcodeEnd = index;
				continue;
			}
		}

		if (char === "*" || char === "_" || char === "~") {
			const run = runLength(title, index);
			const emphasis = emphasisAt(title, index, run);
			if (emphasis) {
				flush();
				nodes.push({ kind: emphasis.kind, children: parseTitle(emphasis.inner) });
				index = emphasis.end;
			} else {
				text += title.slice(index, index + run);
				index += run;
			}
			continue;
		}

		text += char;
		index += 1;
	}

	flush();
	return nodes;
}

/** The title with its Markdown taken away: what a tooltip or a screen reader's label should say. */
export function plainTitle(nodes: readonly TitleNode[]): string {
	return nodes
		.map((node) => {
			if (typeof node === "string") {
				return node;
			}
			return node.kind === "code" ? node.text : plainTitle(node.children);
		})
		.join("");
}

function runLength(source: string, start: number): number {
	const char = source.charAt(start);
	let end = start;
	while (source.charAt(end) === char && end < source.length) {
		end += 1;
	}
	return end - start;
}

/** A code span opens with a run of backticks and closes at the next run of the same length. */
function codeSpanAt(source: string, start: number): { text: string; end: number } | undefined {
	const ticks = runLength(source, start);
	let index = start + ticks;
	while (index < source.length) {
		if (source.charAt(index) !== "`") {
			index += 1;
			continue;
		}
		const closing = runLength(source, index);
		if (closing === ticks) {
			let text = source.slice(start + ticks, index);
			// One space of padding on each side is there to let the code start or end with a backtick.
			if (text.startsWith(" ") && text.endsWith(" ") && text.trim() !== "") {
				text = text.slice(1, -1);
			}
			return text === "" ? undefined : { text, end: index + closing };
		}
		index += closing;
	}
	return undefined;
}

/**
 * Emphasis opening at a run of `*` or `_`: two make it bold, one italic, three both. The opener
 * must touch the text it starts and the closer the text it ends, and an underscore inside a word
 * is part of the word, so `snake_case_name` and `2 * 3` are left alone. Two tildes, never one,
 * strike text through: a single one is how people write "about", as in `~5 minutes`.
 */
function emphasisAt(
	source: string,
	start: number,
	run: number,
): { kind: "strong" | "em" | "del"; inner: string; end: number } | undefined {
	const char = source.charAt(start);
	const after = source.charAt(start + run);
	if (after === "" || SPACE.test(after)) {
		return undefined;
	}
	if (char === "~" && run !== 2) {
		return undefined;
	}
	if (char === "_" && WORD.test(source.charAt(start - 1))) {
		return undefined;
	}

	const size = run >= 2 ? 2 : 1;
	const innerStart = start + size;
	let index = start + run;
	while (index < source.length) {
		const current = source.charAt(index);
		if (current === "\\") {
			index += 2;
			continue;
		}
		if (current === "`") {
			index = codeSpanAt(source, index)?.end ?? index + runLength(source, index);
			continue;
		}
		if (current !== char) {
			index += 1;
			continue;
		}
		const closing = runLength(source, index);
		const end = index + closing;
		const touchesText = !SPACE.test(source.charAt(index - 1));
		const endsWord = char !== "_" || !WORD.test(source.charAt(end));
		const fits = closing === size || (closing === 3 && char !== "~");
		if (fits && touchesText && endsWord) {
			return {
				kind: char === "~" ? "del" : size === 2 ? "strong" : "em",
				inner: source.slice(innerStart, end - size),
				end,
			};
		}
		index = end;
	}
	return undefined;
}
