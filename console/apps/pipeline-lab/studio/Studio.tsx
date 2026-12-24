"use client";

import { StudioProvider } from "./StudioContext";
import { StudioShell } from "./StudioShell";

/**
 * The Research Studio inside the Pipeline lab (backend OPS-0009): six tabs over the lab's
 * step graphs. It keeps its own folder and few ties to the console (`lib/types.ts`,
 * `useOps`, `useOpsEnv`, the `ui` primitives) so it can be launched on its own later.
 */
export function Studio() {
  return (
    <StudioProvider>
      <StudioShell />
    </StudioProvider>
  );
}
