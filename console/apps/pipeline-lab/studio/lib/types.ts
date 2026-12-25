/**
 * The bt-ops types the Studio reads, in one place, so the Studio's ties to the console
 * are this file, `useOps`/`useOpsEnv` and the shared `ui` primitives.
 */
import type { Schemas } from "@console/lib/client";

export type {
  LabGraphExperiment,
  LabGraphResult,
  LabOptions,
  LabRun,
  LabRunItem,
  LabVariant,
  OpsClient,
  Schemas,
} from "@console/lib/client";

export type CatalogOut = Schemas["CatalogOut"];
export type ArchitectIn = Schemas["ArchitectIn"];
export type ArchitectOut = Schemas["ArchitectOut"];
export type ManuscriptOut = Schemas["ManuscriptOut"];
export type TemplateOut = Schemas["TemplateOut"];
export type TemplateCreateIn = Schemas["TemplateCreateIn"];
export type DatasetOut = Schemas["DatasetOut"];
export type DatasetCreateIn = Schemas["DatasetCreateIn"];
export type LabStateGraph = Schemas["LabStateGraphOut"];
