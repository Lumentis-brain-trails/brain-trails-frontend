/**
 * The Studio's saved experiments, on the person's console account (backend
 * `console/apps/pipeline_lab/experiments.py`, Andrea 2026-12-24): what someone was
 * building, reopened from any browser, seen only by its owner. A saved experiment may
 * be half built - a run validates the graph, saving doesn't.
 */
import type { LabGraphExperiment, OpsClient, Schemas } from "./types";

type SavedExperimentOut = Schemas["SavedExperimentOut"];

/** One saved experiment, as the Studio uses it. */
export interface SavedExperiment {
  id: string;
  title: string;
  experiment: LabGraphExperiment;
  /** ISO time of the last save. */
  updatedAt: string;
}

const PATH = "lab/experiments";

function fromOut(out: SavedExperimentOut): SavedExperiment {
  return {
    id: out.id,
    title: out.title,
    experiment: out.config as unknown as LabGraphExperiment,
    updatedAt: out.updated_at,
  };
}

/** The caller's saved experiments, the most recently saved first (the server's order). */
export async function listExperiments(
  client: OpsClient
): Promise<SavedExperiment[]> {
  const rows = await client.get<SavedExperimentOut[]>(PATH);
  return rows.map(fromOut);
}

/**
 * Saves `experiment` - as a new one when `id` is null, else over `id` - and returns
 * the saved entry. Its title is the experiment's own, so the list and header agree.
 */
export async function saveExperiment(
  client: OpsClient,
  id: string | null,
  experiment: LabGraphExperiment
): Promise<SavedExperiment> {
  const body = {
    title: experiment.title ?? "",
    config: experiment as unknown as Record<string, unknown>,
  } satisfies Schemas["SavedExperimentIn"];
  const out = id
    ? await client.put<SavedExperimentOut>(`${PATH}/${id}`, body)
    : await client.post<SavedExperimentOut>(PATH, body);
  return fromOut(out);
}

/** Deletes the caller's saved experiment `id`. */
export async function deleteExperiment(
  client: OpsClient,
  id: string
): Promise<void> {
  await client.delete(`${PATH}/${id}`);
}

/** Whether `current` differs from what was last saved (or opened). */
export function isDirty(
  current: LabGraphExperiment,
  saved: LabGraphExperiment
): boolean {
  return JSON.stringify(current) !== JSON.stringify(saved);
}
