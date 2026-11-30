import { Button, DropdownMenu, Input } from "@cloudflare/kumo";
import { CaretDownIcon, CheckIcon, MagnifyingGlassIcon, type Icon } from "@phosphor-icons/react";
import { Select } from "base-ui-filterable-select/select";
import {
	EFFORT_VALUES,
	NEXT_ACTION_VALUES,
	PRIORITY_VALUES,
	type NextAction,
	type Priority,
} from "@proctologist/core/browser";
import type { ItemRow } from "../../../shared/ipc.js";
import { columnsFor, toggleColumn, type ColumnKey, type ColumnKinds } from "../lib/columns.js";
import {
	EMPTY_FILTERS,
	facetCounts,
	flagCounts,
	isFiltered,
	searchableOptions,
	toggleFacet,
	toggleFlag,
	type Facet,
	type Filters,
	facetsFor,
	flagsFor,
} from "../lib/filters.js";
import { facetLabel, flagLabel, valueLabel } from "../lib/format.js";
import { NEXT_ACTION_ICONS } from "./NextAction.js";
import { PRIORITY_ICONS } from "./VerdictGlyphs.js";

interface FilterBarProps {
	rows: ItemRow[];
	filters: Filters;
	onChange: (filters: Filters) => void;
	shown: number;
	columns: readonly ColumnKey[];
	onColumnsChange: (columns: readonly ColumnKey[]) => void;
	/** Which kind is on show: the facets, flags and columns are the kind's, the bar is shared. */
	kind: ColumnKinds;
	allRepositories: boolean;
	/** The login `gh` is signed in as; the author menu pins it on top. Null until known. */
	viewer: string | null;
}

/** Values worth an option even when nothing matches, so the vocabulary stays visible. */
const ALWAYS_SHOWN: Partial<Record<Facet, readonly string[]>> = {
	nextAction: NEXT_ACTION_VALUES,
	priority: PRIORITY_VALUES,
	effort: EFFORT_VALUES,
};

/** The facets whose values have an icon in the table, so the menu can show the same one. */
function facetIcon(facet: Facet, value: string): Icon | undefined {
	switch (facet) {
		case "nextAction": {
			return NEXT_ACTION_ICONS[value as NextAction];
		}
		case "priority": {
			return PRIORITY_ICONS[value as Priority];
		}
		default: {
			return undefined;
		}
	}
}

/**
 * One row: search, then a menu per facet, then a menu of the yes-or-no properties. A menu's button
 * says what is picked, so the state is readable without opening anything, and the bar is the same
 * height whatever is picked. The counts inside say what choosing an option would leave. The
 * columns menu sits at the far end: it changes what the table shows, not which rows it shows.
 */
export function FilterBar({
	rows,
	filters,
	onChange,
	shown,
	columns,
	onColumnsChange,
	kind,
	allRepositories,
	viewer,
}: FilterBarProps): React.JSX.Element {
	const flags = flagCounts(rows, filters);
	const showing = [
		...filters.flags.map(flagLabel),
		...(filters.includeSnoozed ? ["snoozed"] : []),
		...(filters.includeClosed ? ["closed"] : []),
	];

	return (
		<div className="filters">
			<div className="filter-search">
				<MagnifyingGlassIcon size={14} aria-hidden className="filter-search-icon" />
				<Input
					type="search"
					placeholder="Search"
					value={filters.search}
					onChange={(event) => onChange({ ...filters, search: event.target.value })}
					aria-label="Search titles, authors, labels, summaries and notes"
				/>
			</div>
			{/* The menus scroll as one row when the window is too narrow for them, so the count, Clear
			    and the columns menu stay in reach at the far end. */}
			<div className="filter-menus">
				{facetsFor(kind, allRepositories).map((facet) =>
					facet === "author" ? (
						<SearchableMenu
							key={facet}
							facet="author"
							rows={rows}
							filters={filters}
							onChange={onChange}
							pinned={viewer}
							placeholder="Search authors"
							empty="Nobody matches"
						/>
					) : facet === "label" ? (
						<SearchableMenu
							key={facet}
							facet="label"
							rows={rows}
							filters={filters}
							onChange={onChange}
							pinned={null}
							placeholder="Search labels"
							empty="No label matches"
						/>
					) : (
						<FacetMenu
							key={facet}
							facet={facet}
							rows={rows}
							filters={filters}
							onChange={onChange}
						/>
					),
				)}
				<DropdownMenu>
					<MenuTrigger name="Show" picked={showing} />
					<DropdownMenu.Content align="start" className="filter-menu-content">
						<DropdownMenu.Group>
							<DropdownMenu.Label>Only</DropdownMenu.Label>
							{flagsFor(kind).map((flag) => (
								<DropdownMenu.CheckboxItem
									key={flag}
									checked={filters.flags.includes(flag)}
									onCheckedChange={() => onChange(toggleFlag(filters, flag))}
									disabled={flags.get(flag) === 0 && !filters.flags.includes(flag)}
								>
									<Option label={flagLabel(flag)} count={flags.get(flag)} />
								</DropdownMenu.CheckboxItem>
							))}
						</DropdownMenu.Group>
						<DropdownMenu.Separator />
						{/* Its own section because these widen the list, where everything else narrows it. */}
						<DropdownMenu.Group>
							<DropdownMenu.Label>Also show</DropdownMenu.Label>
							<DropdownMenu.CheckboxItem
								checked={filters.includeSnoozed}
								onCheckedChange={() =>
									onChange({ ...filters, includeSnoozed: !filters.includeSnoozed })
								}
							>
								Snoozed
							</DropdownMenu.CheckboxItem>
							<DropdownMenu.CheckboxItem
								checked={filters.includeClosed}
								onCheckedChange={() =>
									onChange({ ...filters, includeClosed: !filters.includeClosed })
								}
							>
								Closed
							</DropdownMenu.CheckboxItem>
						</DropdownMenu.Group>
					</DropdownMenu.Content>
				</DropdownMenu>
			</div>
			<span className="header-spacer" />
			<span className="header-meta">
				{shown} of {rows.length}
			</span>
			{isFiltered(filters) ? (
				<Button size="xs" variant="ghost" onClick={() => onChange(EMPTY_FILTERS)}>
					Clear
				</Button>
			) : null}
			<ColumnsMenu
				columns={columns}
				onChange={onColumnsChange}
				kind={kind}
				allRepositories={allRepositories}
			/>
		</div>
	);
}

interface FacetMenuProps {
	facet: Facet;
	rows: ItemRow[];
	filters: Filters;
	onChange: (filters: Filters) => void;
}

function FacetMenu({ facet, rows, filters, onChange }: FacetMenuProps): React.JSX.Element {
	const counts = facetCounts(rows, filters, facet);
	const selected = filters.facets[facet];
	// Judged facets list their vocabulary in its own order; the open sets go to `SearchableMenu`.
	const values = [...new Set([...(ALWAYS_SHOWN[facet] ?? []), ...counts.keys(), ...selected])];

	return (
		<DropdownMenu>
			<MenuTrigger
				name={facetLabel(facet)}
				picked={selected.map((value) => valueLabel(facet, value))}
			/>
			<DropdownMenu.Content align="start" className="filter-menu-content facet-menu-content">
				{values.map((value) => {
					const count = counts.get(value) ?? 0;
					const Symbol = facetIcon(facet, value);
					return (
						<DropdownMenu.CheckboxItem
							key={value}
							checked={selected.includes(value)}
							onCheckedChange={() => onChange(toggleFacet(filters, facet, value))}
							disabled={count === 0 && !selected.includes(value)}
						>
							<Option
								label={valueLabel(facet, value)}
								count={count}
								icon={Symbol ? <Symbol size={13} weight="bold" aria-hidden /> : null}
							/>
						</DropdownMenu.CheckboxItem>
					);
				})}
			</DropdownMenu.Content>
		</DropdownMenu>
	);
}

interface SearchableMenuProps {
	facet: "author" | "label";
	rows: ItemRow[];
	filters: Filters;
	onChange: (filters: Filters) => void;
	/** The value that sits on top, marked "(you)": the author menu pins the user's own account. */
	pinned: string | null;
	placeholder: string;
	empty: string;
}

/**
 * An open-set facet as a searchable menu. Authors and labels grow with the repository, so unlike
 * the judged facets these start with a search field rather than listing a fixed vocabulary.
 *
 * Base UI's filterable select rather than Kumo's combobox: it is a select that happens to filter,
 * so the trigger stays a button like its neighbours', the first match is highlighted as you type,
 * and Enter picks it.
 */
function SearchableMenu({
	facet,
	rows,
	filters,
	onChange,
	pinned,
	placeholder,
	empty,
}: SearchableMenuProps): React.JSX.Element {
	const counts = facetCounts(rows, filters, facet);
	const selected = filters.facets[facet];
	const values = searchableOptions(counts, selected, pinned);

	return (
		<Select.FilterProvider autoHighlight>
			<Select.Root
				multiple
				value={selected}
				onValueChange={(next) =>
					onChange({ ...filters, facets: { ...filters.facets, [facet]: next } })
				}
			>
				{/* A combobox is not named by its text, as a button is, so the facet is named outright. */}
				<Select.Trigger
					className="filter-menu"
					data-active={selected.length > 0}
					aria-label={facetLabel(facet)}
				>
					<TriggerLabel name={facetLabel(facet)} picked={selected} />
				</Select.Trigger>
				<Select.Portal>
					<Select.Positioner align="start" sideOffset={8} className="searchable-menu-positioner">
						<Select.Popup
							className="filter-menu-content searchable-menu-content"
							aria-label={facetLabel(facet)}
						>
							<div className="facet-menu-search">
								<Select.Input aria-label={placeholder} placeholder={placeholder} />
							</div>
							<Select.Empty className="searchable-menu-empty">{empty}</Select.Empty>
							{/* Base UI names the list after a Select.Label, and these menus have none. */}
							<Select.List className="searchable-menu-list" aria-label={facetLabel(facet)}>
								{values.map((value) => {
									const count = counts.get(value) ?? 0;
									return (
										// `label` keeps the search to the value: the count and "(you)" are not
										// what anyone types.
										<Select.Item
											key={value}
											value={value}
											label={value}
											disabled={count === 0 && !selected.includes(value)}
											className="searchable-menu-item"
										>
											<Select.ItemIndicator className="searchable-menu-indicator">
												<CheckIcon size={12} weight="bold" />
											</Select.ItemIndicator>
											<Option
												label={value}
												suffix={value === pinned ? <span className="menu-you">(you)</span> : null}
												count={count}
											/>
										</Select.Item>
									);
								})}
							</Select.List>
						</Select.Popup>
					</Select.Positioner>
				</Select.Portal>
			</Select.Root>
		</Select.FilterProvider>
	);
}

interface ColumnsMenuProps {
	columns: readonly ColumnKey[];
	onChange: (columns: readonly ColumnKey[]) => void;
	kind: ColumnKinds;
	allRepositories: boolean;
}

/** Which columns the table draws. The fixed ones are listed, ticked, so the list reads complete. */
function ColumnsMenu({
	columns,
	onChange,
	kind,
	allRepositories,
}: ColumnsMenuProps): React.JSX.Element {
	return (
		<DropdownMenu>
			<MenuTrigger name="Columns" picked={[]} />
			<DropdownMenu.Content align="end" className="filter-menu-content">
				<DropdownMenu.Group>
					<DropdownMenu.Label>Columns</DropdownMenu.Label>
					{columnsFor(kind, allRepositories).map((column) => (
						<DropdownMenu.CheckboxItem
							key={column.key}
							checked={column.fixed === true || columns.includes(column.key)}
							disabled={column.fixed === true}
							onCheckedChange={() => onChange(toggleColumn(columns, column.key))}
						>
							{column.key === "number" ? "Number" : column.label}
						</DropdownMenu.CheckboxItem>
					))}
				</DropdownMenu.Group>
			</DropdownMenu.Content>
		</DropdownMenu>
	);
}

/** "Status" with nothing picked, "Status: Stalled" with one thing, "Status: 2" with more. */
function MenuTrigger({ name, picked }: { name: string; picked: string[] }): React.JSX.Element {
	return (
		<DropdownMenu.Trigger
			render={<button type="button" className="filter-menu" data-active={picked.length > 0} />}
		>
			<TriggerLabel name={name} picked={picked} />
		</DropdownMenu.Trigger>
	);
}

/** What a filter trigger says, shared by the dropdown menus and the searchable ones. */
function TriggerLabel({ name, picked }: { name: string; picked: string[] }): React.JSX.Element {
	return (
		<>
			{picked.length === 0 ? (
				name
			) : (
				<>
					<span className="filter-menu-name">{name}:</span>{" "}
					{picked.length === 1 ? picked[0] : String(picked.length)}
				</>
			)}
			<CaretDownIcon size={11} weight="bold" aria-hidden />
		</>
	);
}

function Option({
	label,
	count,
	icon,
	suffix,
}: {
	label: string;
	count: number | undefined;
	icon?: React.ReactNode;
	suffix?: React.ReactNode;
}): React.JSX.Element {
	return (
		<span className="menu-option">
			<span className="menu-option-label">
				{icon}
				{label}
				{suffix}
			</span>
			<span className="menu-count">{count}</span>
		</span>
	);
}
