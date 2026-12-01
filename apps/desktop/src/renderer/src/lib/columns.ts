import type { SortKey } from "./filters.js";

export interface Column {
	key: Exclude<SortKey, "default">;
	label: string;
	width: string;
	/** Numbers read right, the glyph and badge columns read centred, and words are left alone. */
	align?: "right" | "center";
	/** Dropped when the side panel is open, which shows the same thing in more detail. */
	secondary?: boolean;
	/**
	 * Gives its place to the title while the side panel is open, unless the table is wide enough
	 * for both. The counts and the ages go first: they are worth a glance but identify nothing. The
	 * triage columns go last, and only once the title would otherwise be down to a few words,
	 * because the open panel says the same of the one row being read.
	 */
	yields?: "first" | "last";
	/** Always shown: the table would not identify its rows without it. */
	fixed?: boolean;
	/** Left out until the user asks for it. */
	hiddenByDefault?: boolean;
	/** Which kinds the column means anything for. Left out means both. */
	kinds?: readonly ColumnKinds[];
	/** "all" shows the column only when the scope is every repository at once. */
	scope?: "all";
}

export type ColumnKey = Column["key"];

/** Which kinds a column applies to. Left out means both. */
export type ColumnKinds = "pull_request" | "issue";

export const COLUMNS: readonly Column[] = [
	// Only ever shown at the All scope, where two repositories both have a #42.
	{ key: "repository", label: "Repository", width: "10rem", scope: "all" },
	{ key: "number", label: "#", width: "4rem", align: "right", fixed: true },
	{ key: "title", label: "Title", width: "auto", fixed: true },
	{ key: "author", label: "Author", width: "8rem", secondary: true },
	{ key: "nextAction", label: "Next action", width: "8.5rem", yields: "last" },
	{ key: "priority", label: "Priority", width: "5.5rem", align: "center", yields: "last" },
	{ key: "area", label: "Area", width: "6rem", align: "center", secondary: true },
	{ key: "relevance", label: "Relevance", width: "6.25rem", align: "center", secondary: true },
	// Status says whose court the ball is in, which the next action already implies nearly every
	// time, so it stays available for the curious rather than taking a column from everyone.
	{ key: "status", label: "Status", width: "9.5rem", secondary: true, hiddenByDefault: true },
	{ key: "effort", label: "Effort", width: "4.5rem", align: "center", yields: "last" },
	{
		key: "votes",
		label: "Votes",
		width: "6rem",
		align: "right",
		kinds: ["issue"],
		yields: "first",
	},
	{
		key: "comments",
		label: "Replies",
		width: "4.5rem",
		align: "right",
		kinds: ["issue"],
		yields: "first",
	},
	{ key: "age", label: "Age", width: "3.5rem", align: "right", yields: "first" },
	{ key: "lastActivity", label: "Activity", width: "4.5rem", align: "right", yields: "first" },
];

/** The checkbox column, which is the table's own and not one of the above. */
export const CHECK_COLUMN_WIDTH = "2.25rem";

/** What the title has to be left with, in rem, before the counts and the ages are drawn beside it. */
const TITLE_ROOM = 24;

/** What the title is never taken below, in rem, for the sake of the triage columns. */
const TITLE_FLOOR = 16;

/** Every column not hidden by default, until the user says otherwise. */
export const DEFAULT_COLUMNS: readonly ColumnKey[] = COLUMNS.filter(
	(column) => column.hiddenByDefault !== true,
).map((column) => column.key);

export function isColumnKey(value: unknown): value is ColumnKey {
	return COLUMNS.some((column) => column.key === value);
}

export interface VisibleColumnsOptions {
	compact: boolean;
	kind: ColumnKinds;
	/** True when the scope is every repository, which is the only time the Repository column earns a place. */
	allRepositories: boolean;
}

/**
 * The columns to draw, in the table's own order, whatever order the choice was made in. The set of
 * columns is the kind's; the table itself is shared.
 */
export function visibleColumns(
	chosen: readonly ColumnKey[],
	options: VisibleColumnsOptions,
): Column[] {
	return COLUMNS.filter((column) => {
		if (column.kinds && !column.kinds.includes(options.kind)) {
			return false;
		}
		if (column.scope === "all" && !options.allRepositories) {
			return false;
		}
		return (
			(column.fixed === true || chosen.includes(column.key)) &&
			!(options.compact && column.secondary)
		);
	});
}

/** A set of columns and how wide the table has to be, in rem, to draw them. */
export interface Fitting {
	columns: Column[];
	room: number;
}

/**
 * The ways to draw these columns beside the open panel, from everything down to the bare row: all
 * of them, then less the counts and the ages, then less the triage columns too. The table draws
 * the first one it is wide enough for, and the last one however narrow it is.
 */
export function fittings(columns: readonly Column[]): [Fitting, Fitting, Fitting] {
	const lean = columns.filter((column) => column.yields !== "first");
	const bare = lean.filter((column) => column.yields !== "last");
	return [
		{ columns: [...columns], room: fixedWidth(columns) + TITLE_ROOM },
		{ columns: lean, room: fixedWidth(lean) + TITLE_FLOOR },
		{ columns: bare, room: 0 },
	];
}

/** Every width but the title's is a fixed number of rem, so this is a sum and not a measurement. */
function fixedWidth(columns: readonly Column[]): number {
	return columns.reduce(
		(sum, column) => sum + (column.width === "auto" ? 0 : Number.parseFloat(column.width)),
		Number.parseFloat(CHECK_COLUMN_WIDTH),
	);
}

/** The columns the columns menu offers, which is the kind's own set. */
export function columnsFor(kind: ColumnKinds, allRepositories: boolean): Column[] {
	return COLUMNS.filter(
		(column) =>
			(!column.kinds || column.kinds.includes(kind)) && (column.scope !== "all" || allRepositories),
	);
}

export function toggleColumn(chosen: readonly ColumnKey[], key: ColumnKey): ColumnKey[] {
	return chosen.includes(key) ? chosen.filter((item) => item !== key) : [...chosen, key];
}
