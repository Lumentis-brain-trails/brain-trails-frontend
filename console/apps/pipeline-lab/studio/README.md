# Lumentis Studio (inside the Pipeline lab)

The research studio of backend OPS-0009, shown as the Pipeline lab's "Lumentis Studio"
tab. It builds and runs the lab's step graphs (`"version": 2`) and reads them back as
figures, publication tables and a grounded methods-and-results draft.

It is kept in this folder with few ties to the console so it can be launched on its own
later: `lib/types.ts` (the bt-ops types it reads), `useOps` / `useOpsEnv` (client and the
console's environment switch), `@console/components/useErrorText`, and the product's `ui`
primitives. Its strings are `console.pipelineLab.studio.*`.

- `Studio.tsx`, `StudioContext.tsx` (experiment, selected run polled only while queued or
  running, run history), `StudioShell.tsx` (header, six tabs, history drawer,
  Ctrl/Cmd+Enter runs).
- Tabs: `CompassTab` (Pipeline Compass, AI architect: server, own key or local model,
  chat-subscription paste-back; official blueprints), `CohortTab` (filters, EEG archive
  preview, external datasets), `DagCanvasTab` (palette, inspector, sweeps,
  beginner's guide, save/share template) with `PipelineCanvas` (steps dragged from the
  palette, wires dragged between ports, a wire removed by clicking it) and `ParamInput`
  (each parameter edited within the backend's limits, `PARAM_SPECS` in `lib/dag.ts`), `VisualizationsTab` + `charts.tsx` (raincloud,
  effect sizes, Muse scalp maps, PSD with 1/f fit, connectivity, ERP; the travel curve of `dynamic_states`, percolation curves, the
  Ball Mapper cover; SVG export),
  `TablesTab` (APA, CSV, LaTeX booktabs), `CommunityTab` (template gallery, manuscript
  studio with the numeric hallucination guard).
- `lib/`: pure, unit-tested engines (`dag`, `compass`, `tables`, `hallucinationGuard`,
  `svgExport`, `charts`, `studio`).

Not built yet: chord diagrams, ROC curves, feature-importance bars, the graph between
`dynamic_states`'s states (the lab returns only its counts and bits),
the parameter probe slider, PNG export, and Italian text for the Compass's step
explanations (they come in English from `lib/compass.ts`).
