/**
 * The Studio's saved experiments: synced with the researcher's `bt-ops` account
 * (`/ops/v1/lab/experiments`, backend #295) and mirrored in browser `localStorage` so
 * drafts survive offline sessions and older local-only drafts are preserved.
 */
import type { LabGraphExperiment, SavedExperimentOut } from "./types";

/** One saved experiment, newest `updatedAt` first in `listExperiments`. */
export interface SavedExperiment {
  id: string;
  title: string;
  experiment: LabGraphExperiment;
  /** ISO time of the last save. */
  updatedAt: string;
  /** True when backed by a row on `bt-ops` (`/lab/experiments`). */
  synced?: boolean;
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

/** Every locally cached experiment, most recently saved first. */
export function listExperiments(storage: Storage | null): SavedExperiment[] {
  return read(storage).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Convert account-stored `/lab/experiments` rows into `SavedExperiment` items. */
export function fromServerExperiments(
  rows: readonly SavedExperimentOut[]
): SavedExperiment[] {
  const out: SavedExperiment[] = [];
  for (const r of rows) {
    if (!r.config || typeof r.config !== "object") continue;
    const cfg = r.config as unknown as LabGraphExperiment;
    if (!Array.isArray(cfg.steps)) continue;
    out.push({
      id: r.id,
      title: r.title || cfg.title || "",
      experiment: { ...cfg, title: r.title || cfg.title || "" },
      updatedAt: r.updated_at,
      synced: true,
    });
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Merge account-saved experiments with any unsynced local-only drafts, newest first. */
export function mergeSavedExperiments(
  serverRows: readonly SavedExperimentOut[] | undefined,
  localRows: readonly SavedExperiment[]
): SavedExperiment[] {
  if (!serverRows) return [...localRows];
  const remote = fromServerExperiments(serverRows);
  const remoteIds = new Set(remote.map((r) => r.id));
  const localOnly = localRows.filter((l) => !l.synced && !remoteIds.has(l.id));
  return [...remote, ...localOnly].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
}

/**
 * Saves `experiment` in local storage under `id` (a new id when null) and returns the
 * saved entry. When `synced` is true, records that the ID exists on `bt-ops`.
 */
export function saveExperiment(
  storage: Storage | null,
  id: string | null,
  experiment: LabGraphExperiment,
  now: Date = new Date(),
  newId: () => string = () => crypto.randomUUID(),
  synced = false
): SavedExperiment {
  const entry: SavedExperiment = {
    id: id ?? newId(),
    title: experiment.title ?? "",
    experiment,
    updatedAt: now.toISOString(),
    ...(synced ? { synced: true } : {}),
  };
  const rest = read(storage).filter((e) => e.id !== entry.id);
  write(storage, [entry, ...rest]);
  return entry;
}

/** Removes the experiment `id` from local storage; a missing one is not an error. */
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
