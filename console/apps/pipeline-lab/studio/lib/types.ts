/**
 * The bt-ops types the Studio reads, in one place, so the Studio's ties to the console
 * are this file, `useOps`/`useOpsEnv` and the shared `ui` primitives.
 */
import type { Schemas } from "@console/lib/client";

export type {
  LabGraphExperiment,
  LabGraphResult,
  LabOptions,
  LabPin,
  LabProbe,
  LabProbeResult,
  LabRun,
  LabRunItem,
  LabSample,
  LabStop,
  LabVariant,
  OpsClient,
  Schemas,
} from "@console/lib/client";

export type CatalogOut = Schemas["CatalogOut"];
export type ArchitectIn = Schemas["ArchitectIn"];
export type ArchitectOut = Schemas["ArchitectOut"];
export type BrainstormIn = Schemas["BrainstormIn"];
export type BrainstormOut = Schemas["BrainstormOut"];
export type ManuscriptOut = Schemas["ManuscriptOut"];
export type TemplateOut = Schemas["TemplateOut"];
export type TemplateCreateIn = Schemas["TemplateCreateIn"];
export type DatasetOut = Schemas["DatasetOut"];
export type DatasetCreateIn = Schemas["DatasetCreateIn"];
export type EdfFileIn = Schemas["EdfFileIn"];
export type OpenNeuroDatasetHit = Schemas["OpenNeuroDatasetHit"];
export type CovariateMergeIn = Schemas["CovariateMergeIn"];
export type ComputeTargetOut = Schemas["ComputeTargetOut"];
export type ComputeTargetCreateIn = Schemas["ComputeTargetCreateIn"];
export type ComputeTargetVerifyOut = Schemas["ComputeTargetVerifyOut"];
export type JobBundleOut = Schemas["JobBundleOut"];
export type RemoteRunSyncOut = Schemas["RemoteRunSyncOut"];
export type BundleCompleteIn = Schemas["BundleCompleteIn"];
export type LabStateGraph = Schemas["LabStateGraphOut"];
export type SavedExperimentIn = Schemas["SavedExperimentIn"];
export type SavedExperimentOut = Schemas["SavedExperimentOut"];
