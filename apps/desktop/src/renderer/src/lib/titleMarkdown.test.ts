import { describe, expect, it } from "vitest";
import { parseTitle, plainTitle } from "./titleMarkdown.js";

describe("parseTitle", () => {
	it("leaves a plain title as it is", () => {
		expect(parseTitle("[select] Fix the popup position")).toEqual([
			"[select] Fix the popup position",
		]);
		expect(parseTitle("")).toEqual([]);
	});

	it("reads code spans", () => {
		expect(parseTitle("Fix `onValueChange` in `Select.Root`")).toEqual([
			"Fix ",
			{ kind: "code", text: "onValueChange" },
			" in ",
			{ kind: "code", text: "Select.Root" },
		]);
	});

	it("keeps Markdown inside a code span literal", () => {
		expect(parseTitle("Type `Array<*>` and `__proto__`")).toEqual([
			"Type ",
			{ kind: "code", text: "Array<*>" },
			" and ",
			{ kind: "code", text: "__proto__" },
		]);
	});

	it("lets a longer run of backticks hold a backtick", () => {
		expect(parseTitle("Escape `` ` `` in output")).toEqual([
			"Escape ",
			{ kind: "code", text: "`" },
			" in output",
		]);
	});

	it("leaves an unclosed backtick as text", () => {
		expect(parseTitle("A stray ` in the title")).toEqual(["A stray ` in the title"]);
	});

	it("reads bold and italics in both spellings", () => {
		expect(parseTitle("**Breaking**: drop *old* API")).toEqual([
			{ kind: "strong", children: ["Breaking"] },
			": drop ",
			{ kind: "em", children: ["old"] },
			" API",
		]);
		expect(parseTitle("__Breaking__: drop _old_ API")).toEqual([
			{ kind: "strong", children: ["Breaking"] },
			": drop ",
			{ kind: "em", children: ["old"] },
			" API",
		]);
	});

	it("nests emphasis and code", () => {
		expect(parseTitle("**Remove `legacy` and *all* shims**")).toEqual([
			{
				kind: "strong",
				children: [
					"Remove ",
					{ kind: "code", text: "legacy" },
					" and ",
					{ kind: "em", children: ["all"] },
					" shims",
				],
			},
		]);
		expect(parseTitle("***both***")).toEqual([
			{ kind: "strong", children: [{ kind: "em", children: ["both"] }] },
		]);
	});

	it("does not take identifiers, globs or arithmetic for emphasis", () => {
		for (const title of [
			"Rename snake_case_name to other_name",
			"Include *.d.ts and *.js files",
			"Compute 2 * 3 * 4",
			"An unclosed *star",
			"Trailing space * here*",
		]) {
			expect(parseTitle(title)).toEqual([title]);
		}
	});

	it("strikes through text between double tildes only", () => {
		expect(parseTitle("~~WIP~~ Add **`multiple`** prop")).toEqual([
			{ kind: "del", children: ["WIP"] },
			" Add ",
			{ kind: "strong", children: [{ kind: "code", text: "multiple" }] },
			" prop",
		]);
		for (const title of [
			"Takes ~5 minutes, or ~10~ at worst",
			"Unclosed ~~strike",
			"~~~fence~~~",
		]) {
			expect(parseTitle(title)).toEqual([title]);
		}
	});

	it("turns GitHub's emoji shortcodes into the emoji", () => {
		expect(parseTitle(":bug: Fix crash :+1:")).toEqual(["🐛 Fix crash 👍"]);
		expect(parseTitle(":bug::rocket:Ship")).toEqual(["🐛🚀Ship"]);
		expect(parseTitle("*:white_check_mark: done*")).toEqual([
			{ kind: "em", children: ["✅ done"] },
		]);
	});

	it("leaves unknown shortcodes, times and code alone", () => {
		for (const title of [
			"Hello :octocat: and :not_an_emoji:",
			"Runs at 10:30:45",
			"a::b::c",
			"std::x::y",
			":constructor:",
		]) {
			expect(parseTitle(title)).toEqual([title]);
		}
		expect(parseTitle("`:bug:`")).toEqual([{ kind: "code", text: ":bug:" }]);
	});

	it("honours backslash escapes", () => {
		expect(parseTitle(String.raw`Literal \*stars\* and \`ticks\``)).toEqual([
			"Literal *stars* and `ticks`",
		]);
	});

	it("leaves links and HTML as typed", () => {
		const title = "See [docs](https://example.test) and <b>this</b>";
		expect(parseTitle(title)).toEqual([title]);
	});
});

describe("plainTitle", () => {
	it("drops the Markdown and keeps the words", () => {
		expect(plainTitle(parseTitle("**Fix** `value` in *Select*"))).toBe("Fix value in Select");
	});
});
