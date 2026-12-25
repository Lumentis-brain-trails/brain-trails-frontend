/**
 * The Studio's saved experiments: what someone was building, kept in this browser so
 * they can pick it up again (Andrea, 2026-12-24). A saved experiment may be half built
 * - the backend's templates validate a whole graph, so they can't hold one - and is
 * not shared; a server-side store can replace this behind the same functions.
 */
import type { LabGraphExperiment } from "./types";

/** One saved experiment, newest `updatedAt` first in `listExperiments`. */
export interface SavedExperiment {
  id: string;
  title: string;
  experiment: LabGraphExperiment;
  /** ISO time of the last save. */
  updatedAt: string;
}

/** The storage key; the suffix is bumped if the shape ever changes. */
export const EXPERIMENTS_KEY = "lumentis-studio.experiments.v1";

/** The browser's storage, or null where there is none (server render, privacy mode). */
export function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function read(storage: Storage | null): SavedExperiment[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(EXPERIMENTS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is SavedExperiment =>
        typeof e === "object" &&
        e !== null &&
        typeof (e as SavedExperiment).id === "string" &&
        typeof (e as SavedExperiment).updatedAt === "string" &&
        typeof (e as SavedExperiment).experiment === "object"
    );
  } catch {
    return [];
  }
}

function write(storage: Storage | null, all: SavedExperiment[]): void {
  storage?.setItem(EXPERIMENTS_KEY, JSON.stringify(all));
}

/** Every saved experiment, the most recently saved first. */
export function listExperiments(storage: Storage | null): SavedExperiment[] {
  return read(storage).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/**
 * Saves `experiment` under `id` (a new id when null) and returns the saved entry. Its
 * title is the experiment's own, so the list and the header always agree.
 */
export function saveExperiment(
  storage: Storage | null,
  id: string | null,
  experiment: LabGraphExperiment,
  now: Date = new Date(),
  newId: () => string = () => crypto.randomUUID()
): SavedExperiment {
  const entry: SavedExperiment = {
    id: id ?? newId(),
    title: experiment.title ?? "",
    experiment,
    updatedAt: now.toISOString(),
  };
  const rest = read(storage).filter((e) => e.id !== entry.id);
  write(storage, [entry, ...rest]);
  return entry;
}

/** Removes the experiment `id`; a missing one is not an error. */
export function deleteExperiment(storage: Storage | null, id: string): void {
  write(
    storage,
    read(storage).filter((e) => e.id !== id)
  );
}

/** Whether `current` differs from what was last saved (or loaded). */
export function isDirty(
  current: LabGraphExperiment,
  saved: LabGraphExperiment
): boolean {
  return JSON.stringify(current) !== JSON.stringify(saved);
}
