"use client";

import { StudioProvider } from "./StudioContext";
import { StudioShell } from "./StudioShell";
import type { LabGraphExperiment } from "./lib/types";

/**
 * The Lumentis Studio, the Pipeline lab's whole screen (backend OPS-0009): six tabs over
 * the lab's step graphs, opened on `initial` when a run's experiment is copied. It keeps its own folder and few ties to the console (`lib/types.ts`,
 * `useOps`, `useOpsEnv`, the `ui` primitives) so it can be launched on its own later.
 */
export function Studio({ initial }: { initial?: LabGraphExperiment }) {
  return (
    <StudioProvider initial={initial}>
      <StudioShell />
    </StudioProvider>
  );
}
