import { describe, expect, it } from "vitest";
import { columnsFor, DEFAULT_COLUMNS, fittings, toggleColumn, visibleColumns } from "./columns.js";

/** The usual case: pull requests, one repository. */
const pulls = { compact: false, kind: "pull_request" as const, allRepositories: false };

describe("visibleColumns", () => {
	it("shows every column of the kind but status by default", () => {
		expect(visibleColumns(DEFAULT_COLUMNS, pulls)).toEqual(
			columnsFor("pull_request", false).filter((column) => column.key !== "status"),
		);
	});

	it("gives each kind its own columns", () => {
		const issues = visibleColumns(DEFAULT_COLUMNS, { ...pulls, kind: "issue" }).map((c) => c.key);
		expect(issues).toContain("comments");
		expect(visibleColumns(DEFAULT_COLUMNS, pulls).map((c) => c.key)).not.toContain("comments");
	});

	it("shows the repository only when the scope is every repository", () => {
		expect(visibleColumns(DEFAULT_COLUMNS, pulls).map((c) => c.key)).not.toContain("repository");
		expect(
			visibleColumns([...DEFAULT_COLUMNS, "repository"], { ...pulls, allRepositories: true }).map(
				(c) => c.key,
			),
		).toContain("repository");
	});

	it("keeps the fixed columns whatever was chosen", () => {
		expect(visibleColumns([], pulls).map((column) => column.key)).toEqual(["number", "title"]);
	});

	it("draws chosen columns in the table's order, not the order they were chosen in", () => {
		expect(visibleColumns(["age", "author"], pulls).map((column) => column.key)).toEqual([
			"number",
			"title",
			"author",
			"age",
		]);
	});

	it("drops the secondary columns while the panel is open", () => {
		const keys = visibleColumns(DEFAULT_COLUMNS, { ...pulls, compact: true }).map(
			(column) => column.key,
		);
		expect(keys).not.toContain("author");
		expect(keys).toContain("nextAction");
	});
});

const keys = (columns: readonly { key: string }[]): string[] => columns.map((c) => c.key);

describe("fittings", () => {
	const issues = visibleColumns(DEFAULT_COLUMNS, { ...pulls, kind: "issue", compact: true });
	const [full, lean, bare] = fittings(issues);

	it("starts from every column", () => {
		expect(full.columns).toEqual(issues);
	});

	it("drops the counts and the ages first and keeps what triages a row", () => {
		expect(keys(lean.columns)).toEqual(["number", "title", "nextAction", "priority", "effort"]);
	});

	it("comes down to what identifies a row", () => {
		expect(keys(bare.columns)).toEqual(["number", "title"]);
	});

	it("asks for the fixed widths and the title's room on top", () => {
		// 2.25 for the checkbox, 4 for the number, 18.5 for the triage columns, 18.5 for the counts
		// and the ages, and 24 left to the title.
		expect(full.room).toBe(67.25);
		// The same less the counts and the ages, with the title let down to 16.
		expect(lean.room).toBe(40.75);
	});

	it("asks for less at every step, so a narrowing table only ever loses columns", () => {
		expect(full.room).toBeGreaterThan(lean.room);
		expect(lean.room).toBeGreaterThan(bare.room);
	});
});

describe("toggleColumn", () => {
	it("adds a column that is missing and removes one that is present", () => {
		expect(toggleColumn(["age"], "author")).toEqual(["age", "author"]);
		expect(toggleColumn(["age", "author"], "author")).toEqual(["age"]);
	});
});
