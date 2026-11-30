import { useCallback, useEffect, useRef, useState } from "react";
import { useApi } from "../api.js";
import { isDeepEqual } from "../lib/equal.js";
import type {
	AgentCatalogs,
	Config,
	ErrorEntry,
	Job,
	RepositorySummary,
} from "../../../shared/ipc.js";

export interface Loadable<T> {
	/** Kept, by identity, across reloads that read the same. */
	value: T | undefined;
	/**
	 * True until the first answer to the current question arrives. A reload does not set it: what
	 * is shown stays until the answer replaces it, and a view that swapped in a placeholder every
	 * time would tear the window down for every change the main process announces.
	 */
	loading: boolean;
	error: string | undefined;
	/** Loads again, shortly; see `RELOAD_DELAY`. */
	reload: () => void;
}

/**
 * How long a reload waits for company. Calls that land within a moment of each other are folded
 * into one load, because an assessment run announces a change every time a pull request starts or
 * finishes, and re-reading everything for each of six agents would be what makes the window
 * sluggish.
 */
export const RELOAD_DELAY = 150;

function message(cause: unknown): string {
	return cause instanceof Error ? cause.message : String(cause);
}

/** Loads once, then again whenever `reload` is called or a dependency changes. */
function useLoadable<T>(load: () => Promise<T>, deps: unknown[]): Loadable<T> {
	const [value, setValue] = useState<T | undefined>(undefined);
	const [error, setError] = useState<string | undefined>(undefined);
	const [loading, setLoading] = useState(true);
	const [nonce, setNonce] = useState(0);

	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const asked = useRef<(() => Promise<T>) | undefined>(undefined);

	// eslint-disable-next-line react-hooks/exhaustive-deps -- the caller states the dependencies
	const run = useCallback(load, deps);

	useEffect(() => {
		let cancelled = false;
		// A new question, as opposed to the same one asked again.
		if (asked.current !== run) {
			asked.current = run;
			setLoading(true);
		}

		const fetchOnce = async (): Promise<void> => {
			try {
				const next = await run();
				if (!cancelled) {
					setValue((current) => (isDeepEqual(current, next) ? current : next));
					setError(undefined);
				}
			} catch (cause) {
				if (!cancelled) {
					setError(message(cause));
				}
			} finally {
				if (!cancelled) {
					setLoading(false);
				}
			}
		};

		void fetchOnce();
		return () => {
			cancelled = true;
		};
	}, [run, nonce]);

	useEffect(() => () => clearTimeout(timer.current), []);

	const reload = useCallback(() => {
		clearTimeout(timer.current);
		timer.current = setTimeout(() => setNonce((n) => n + 1), RELOAD_DELAY);
	}, []);

	return { value, loading, error, reload };
}

export function useRepositories(): Loadable<RepositorySummary[]> {
	const api = useApi();
	const loadable = useLoadable(() => api.listRepositories(), [api]);

	useEffect(() => {
		const stop = [
			api.on("data-changed", loadable.reload),
			api.on("config-changed", loadable.reload),
		];
		return () => {
			for (const off of stop) {
				off();
			}
		};
	}, [api, loadable.reload]);

	return loadable;
}

export function useConfig(): Loadable<Config> {
	const api = useApi();
	const loadable = useLoadable(() => api.getConfig(), [api]);

	useEffect(() => api.on("config-changed", loadable.reload), [api, loadable.reload]);

	return loadable;
}

/** Read once per window; what an agent offers only changes when the agent itself is updated. */
export function useAgentCatalogs(): Loadable<AgentCatalogs> {
	const api = useApi();
	return useLoadable(() => api.listAgentCatalogs(), [api]);
}

/**
 * Read whenever the items page mounts, which a switch between pull requests and issues does. That
 * costs nothing, as the main process keeps the login once it has it, and it is also how a lookup
 * that failed, offline say, gets another go.
 */
export function useViewerLogin(): string | null {
	const api = useApi();
	return useLoadable(() => api.getViewerLogin(), [api]).value ?? null;
}

/** This session's jobs, newest first, kept in step with the main process's own events. */
export function useJobs(): Job[] {
	const api = useApi();
	const [jobs, setJobs] = useState<Job[]>([]);

	useEffect(() => {
		let cancelled = false;
		const load = async (): Promise<void> => {
			const all = await api.listJobs();
			if (!cancelled) {
				setJobs(all);
			}
		};
		void load();

		const stop = api.on("job-changed", (job) => {
			setJobs((current) =>
				current.some((item) => item.id === job.id)
					? current.map((item) => (item.id === job.id ? job : item))
					: [job, ...current],
			);
		});

		return () => {
			cancelled = true;
			stop();
		};
	}, [api]);

	return jobs;
}

/** What went wrong this session, newest first, kept current as more goes wrong. */
export function useErrors(): ErrorEntry[] {
	const api = useApi();
	const [errors, setErrors] = useState<ErrorEntry[]>([]);

	useEffect(() => {
		let cancelled = false;
		// One that arrives while the list is loading is in the list as well, so it is added once.
		const add = (entry: ErrorEntry): void => {
			setErrors((current) =>
				current.some((item) => item.id === entry.id) ? current : [entry, ...current],
			);
		};
		const load = async (): Promise<void> => {
			const all = await api.listErrors();
			if (!cancelled) {
				setErrors((current) => [
					...current.filter((item) => !all.some((each) => each.id === item.id)),
					...all,
				]);
			}
		};
		void load();

		const stopAdding = api.on("error-logged", add);
		const stopClearing = api.on("errors-cleared", () => setErrors([]));
		return () => {
			cancelled = true;
			stopAdding();
			stopClearing();
		};
	}, [api]);

	return errors;
}
