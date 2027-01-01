import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IntlEn } from "@console/i18n/testing";
import { StudioStateProvider, type StudioState } from "./StudioContext";
import { StudioShell } from "./StudioShell";
import { defaultExperiment } from "./lib/dag";
import type { StudioStage, StudioTab } from "./lib/studio";
import type {
  LabGraphExperiment,
  LabGraphResult,
  LabOptions,
  LabRun,
  OpsClient,
} from "./lib/types";

function makeClient(): OpsClient {
  return {
    get: vi.fn((path: string) => {
      if (path.startsWith("lab/datasets")) return Promise.resolve([]) as never;
      if (path.startsWith("lab/compute-targets"))
        return Promise.resolve([]) as never;
      if (path.startsWith("lab/openneuro/search"))
        return Promise.resolve([
          {
            accession: "ds004504",
            name: "Alzheimer's Resting EEG",
            participants: 88,
            modality: "EEG",
            licence: "CC0",
            summary: "88 subjects",
            s3_uri: "s3://openneuro.org/ds004504/",
          },
        ]) as never;
      if (path.startsWith("lab/catalog"))
        return Promise.resolve({ methods: [] }) as never;
      if (path.startsWith("lab/blueprints"))
        return Promise.resolve({ items: [] }) as never;
      return Promise.resolve({}) as never;
    }),
    post: vi.fn(() => Promise.resolve({}) as never),
    put: vi.fn(() => Promise.resolve({}) as never),
    delete: vi.fn(() => Promise.resolve({}) as never),
    page: vi.fn(
      () => Promise.resolve({ items: [], next_cursor: null }) as never
    ),
    file: vi.fn(() => Promise.resolve(new Blob()) as never),
  };
}

const MOCK_OPTIONS = {
  available: true,
  research_recordings: 24,
  research_people: 8,
  protocol_ids: [{ value: "p1", count: 24 }],
  block_kinds: [
    { value: "baseline", count: 24 },
    { value: "gonogo", count: 24 },
    { value: "rest", count: 12 },
  ],
  block_labels: [
    { value: "Eyes Closed", count: 12 },
    { value: "Go/No-Go", count: 12 },
  ],
  trial_labels: [
    { value: "go", count: 120 },
    { value: "nogo", count: 40 },
  ],
  devices: [{ value: "muse2", count: 24 }],
  age_bands: [{ value: "25-34", count: 8 }],
  sexes: [
    { value: "F", count: 4 },
    { value: "M", count: 4 },
  ],
  context_items: ["sleep_hours", "stress_level"],
  embedders: ["petrus", "luna-base", "labram-base", "band_power"],
  measures: ["entropy", "recurrence"],
  max_recordings_cap: 500,
} as unknown as LabOptions;

const RICH_RESULT = {
  version: 2,
  unit: "recording_block",
  summary: {
    n_recordings: 24,
    n_people: 8,
    n_windows: 1440,
    embedder: "petrus:1",
    dim: 512,
    reduced_dim: 8,
    date_first: null,
    date_last: null,
    data_fingerprint: "abc12345",
    skipped: {},
    labels: [
      { label: "baseline", windows: 720, people: 8 },
      { label: "gonogo", windows: 720, people: 8 },
    ],
  },
  timing: { load: 0.4, encode: 1.1 },
  variants: [
    {
      name: "Primary",
      overrides: {},
      columns: [
        { name: "spec.alpha", step: "spec", value: "alpha" },
        { name: "spec.aperiodic", step: "spec", value: "aperiodic" },
      ],
      rows: [
        {
          person: "p01",
          session: 1,
          block: 1,
          label: "baseline",
          n_windows: 45,
          values: [1.42, 1.68],
        },
        {
          person: "p01",
          session: 1,
          block: 2,
          label: "gonogo",
          n_windows: 45,
          values: [0.94, 1.31],
        },
        {
          person: "p02",
          session: 1,
          block: 1,
          label: "baseline",
          n_windows: 45,
          values: [1.38, 1.61],
        },
        {
          person: "p02",
          session: 1,
          block: 2,
          label: "gonogo",
          n_windows: 45,
          values: [0.89, 1.25],
        },
      ],
      observations: [],
      warnings: [],
      graphs: [],
      scores: [
        {
          name: "clf.auc_new_person",
          value: 0.842,
          detail: {
            classifier: "logistic",
            ci_low: 0.78,
            ci_high: 0.9,
            balanced_accuracy: 0.82,
            f1: 0.81,
            roc: {
              fpr: [0, 0.15, 0.35, 1],
              tpr: [0, 0.72, 0.89, 1],
            },
            confusion: { tn: 19, fp: 4, fn: 5, tp: 20 },
            top_features: [
              { feature: "spec.alpha", importance: 0.91 },
              { feature: "spec.aperiodic", importance: 0.64 },
            ],
          },
        },
        { name: "clf.auc_shuffled_new_person", value: 0.512, detail: {} },
        { name: "clf.auc_time_only_new_person", value: 0.498, detail: {} },
      ],
      statistics: {
        pairwise: [
          {
            measure: "spec.alpha",
            test: "paired_t",
            label_a: "baseline",
            label_b: "gonogo",
            n_a: 8,
            n_b: 8,
            n_paired: 8,
            mean_a: 1.4,
            sd_a: 0.08,
            mean_b: 0.915,
            sd_b: 0.07,
            difference: 0.485,
            ci_low: 0.22,
            ci_high: 0.75,
            statistic: 4.18,
            df: 7,
            p_value: 0.0041,
            p_adjusted: 0.0082,
            significant: true,
            effect_name: "cohens_dz",
            effect_size: 1.48,
          },
          {
            measure: "noise_metric",
            test: "paired_t",
            label_a: "baseline",
            label_b: "gonogo",
            n_a: 8,
            n_b: 8,
            n_paired: 8,
            mean_a: 0.5,
            sd_a: 0.12,
            mean_b: 0.49,
            sd_b: 0.11,
            difference: 0.01,
            ci_low: -0.18,
            ci_high: 0.2,
            statistic: 0.31,
            df: 7,
            p_value: 0.76,
            p_adjusted: 0.76,
            significant: false,
            effect_name: "cohens_dz",
            effect_size: 0.11,
          },
        ],
      },
      mixed_models: {
        models: [],
        correlation_method: "pearson",
        correlations: {
          variables: ["spec.alpha", "spec.aperiodic"],
          pairs: [
            {
              var_a: "spec.alpha",
              var_b: "spec.aperiodic",
              n: 16,
              r: 0.74,
              p_value: 0.004,
              q_fdr: 0.008,
            },
          ],
        },
      },
      connectivities: [
        {
          label: "baseline",
          band: "alpha",
          metric: "wpli",
          n_windows: 720,
          channels: ["TP9", "AF7", "AF8", "TP10"],
          matrix: [
            [1, 0.42, 0.31, 0.55],
            [0.42, 1, 0.68, 0.29],
            [0.31, 0.68, 1, 0.47],
            [0.55, 0.29, 0.47, 1],
          ],
        },
      ],
    },
  ],
  samples: [],
} as unknown as LabGraphResult;

function Harness({
  initialStage,
  initialTab,
  initialRun,
}: {
  initialStage?: StudioStage;
  initialTab?: StudioTab;
  initialRun?: LabRun;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false } },
      })
  );
  const [experiment, setExperiment] = useState<LabGraphExperiment>(() =>
    defaultExperiment()
  );
  const [stage, setStage] = useState<StudioStage>(
    initialStage ?? (initialTab ? "workspace" : "setup")
  );
  const [tab, setTab] = useState<StudioTab>(initialTab ?? "canvas");
  const [client] = useState(() => makeClient());

  const state: StudioState = {
    env: "beta",
    client,
    options: MOCK_OPTIONS,
    experiment,
    setExperiment,
    stage,
    setStage,
    tab,
    setTab,
    runId: initialRun?.id ?? null,
    setRunId: vi.fn(),
    run: initialRun,
    runs: initialRun
      ? [
          {
            id: initialRun.id,
            title: initialRun.title,
            status: initialRun.status,
            created_at: initialRun.created_at,
            created_by_email: "researcher@braintrails.online",
          } as never,
        ]
      : [],
    submit: vi.fn(),
    submitting: false,
    submitError: null,
    savedId: "exp-server-1",
    savedOnServer: true,
    saving: false,
    dirty: false,
    save: vi.fn(),
    openExperiment: vi.fn(),
    saved: [],
    removeSaved: vi.fn(),
  };

  return (
    <IntlEn>
      <QueryClientProvider client={queryClient}>
        <StudioStateProvider value={state}>
          <StudioShell />
        </StudioStateProvider>
      </QueryClientProvider>
    </IntlEn>
  );
}

afterEach(() => {
  cleanup();
});

describe("Lumentis Studio UI & functional overhaul", () => {
  it("renders full-page Setup BEFORE any tabs appear, then enters tailored Working Mode", () => {
    render(<Harness />);

    // Full-page Setup stage: Step 0 Data Source bar, rainbow Lumentis Studio title, NO "Lumentis Neural Lab" badge, NO tabs yet!
    expect(
      screen.getByText(/Step 0 · Data source & capabilities/i)
    ).toBeInTheDocument();
    expect(screen.getByText("Lumentis Studio")).toBeInTheDocument();
    expect(screen.queryByText(/Lumentis Neural Lab/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Start an experiment" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Quick-start templates" })
    ).toBeInTheDocument();

    // Open Quick-Start templates (clean cards only — manual form stays tucked away)
    fireEvent.click(
      screen.getByRole("button", { name: "Quick-start templates" })
    );
    expect(
      screen.getByText("Quick-start research pipelines")
    ).toBeInTheDocument();
    expect(screen.getByText("Resting-state biomarkers")).toBeInTheDocument();
    expect(
      screen.getByText("Foundation models vs classical bands")
    ).toBeInTheDocument();
    expect(screen.queryByText("Pipeline compass")).not.toBeInTheDocument();

    const openButtons = screen.getAllByRole("button", {
      name: "Open on canvas",
    });
    fireEvent.click(openButtons[0]!);

    // AFTER setup: tabs appear (5 clean workspace tabs, no Compass tab) & Readiness/Saved status
    expect(screen.getByRole("tablist")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Compass/i })).toBeNull();
    expect(screen.getByRole("tab", { name: "Data" })).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "Paper & share" })
    ).toBeInTheDocument();
    expect(screen.getByText(/Ready · \d+ steps/)).toBeInTheDocument();
    expect(screen.getByText("Saved")).toBeInTheDocument();

    // Working Mode palette is TAILORED to Resting-state biomarkers (hides unrelated Map/Dynamics lanes until "All")
    // Canvas defaults to Vertical orientation (shows switch to "↔ Horizontal")
    expect(screen.getByText("Data source")).toBeInTheDocument();
    expect(screen.getByText("↔ Horizontal")).toBeInTheDocument();
    expect(screen.queryByTestId("lane-map")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("All"));
    expect(screen.getByTestId("lane-map")).toBeInTheDocument();
  }, 20_000);

  it("supports progressive Goal-First Funnel with plain-language ? explainers and Open Public EEG Catalog search", () => {
    render(<Harness />);

    // Open Step-by-step builder (Goal -> Strategy -> Fine variations)
    fireEvent.click(
      screen.getByRole("button", { name: "Step-by-step builder" })
    );
    expect(
      screen.getByText("1. What is your big-picture research goal?")
    ).toBeInTheDocument();

    // Tap '?' explainer button -> reveals plain-language explanation without requiring jargon knowledge
    const explainBtns = screen.getAllByRole("button", {
      name: "Explain this option in plain language",
    });
    fireEvent.click(explainBtns[0]!);
    expect(
      screen.getByText(
        /Best when participants experience two or more conditions/i
      )
    ).toBeInTheDocument();

    // Switch goal to recognition prediction -> offers linear, nonlinear ensemble, and foundation model strategies
    fireEvent.click(
      screen.getByText(/Recognize tasks or predict recognition % from markers/i)
    );
    expect(
      screen.getByText(/Nonlinear ML heads \(RBF-SVM & Random Forest\)/i)
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByText(/Nonlinear ML heads \(RBF-SVM & Random Forest\)/i)
    );
    fireEvent.click(screen.getByRole("button", { name: "Open on canvas" }));

    // Switch to Data tab -> Loaded Datasets Shelf, Dataset Explorer & Open Public EEG Catalog (No DUA)
    fireEvent.click(screen.getByRole("tab", { name: "Data" }));
    expect(
      screen.getByText("Data sources & loaded datasets")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Dataset explorer & health radar")
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Search public EEG datasets" })
    );
    expect(
      screen.getByText(/Focused Attention & Mental Arithmetic Workload/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/EEG Motor Movement & Imagery/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Stream any OpenNeuro EEG study directly/i)
    ).toBeInTheDocument();

    // Switch to Upload CSV / Postgres tab -> verifies .edf upload, Neon/Postgres, REDCap & S3 options
    fireEvent.click(screen.getByText("Upload CSV / Postgres"));
    expect(
      screen.getByText("Upload my EEG files (.edf / .edf+)")
    ).toBeInTheDocument();
    expect(
      screen.getByText("REDCap clinical project (API token)")
    ).toBeInTheDocument();

    // Open Compute & HPC Runners modal from header -> verifies DRAC Slurm, Arbutus, NSG-R, AWS & EuroHPC options
    fireEvent.click(screen.getByTestId("compute-target-button"));
    expect(screen.getByText("Compute & HPC runners")).toBeInTheDocument();
    fireEvent.click(
      screen.getByText(
        /\+ Add compute resource \(DRAC \/ Cloud \/ NSG \/ EuroHPC\)/i
      )
    );
    expect(screen.getByText("narval.alliancecan.ca")).toBeInTheDocument();
    expect(
      screen.getByText(/NSG-R on SDSC Expanse \+ \$NEMARPATH/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/EBRAINS Fenix & EuroHPC/i)).toBeInTheDocument();

    // Switch to Free GPUs & storage for scientists guide -> verifies worldwide NSG + EBRAINS (even under Canada filter!) + justification generator
    fireEvent.click(screen.getByText("Free GPUs & storage for scientists"));
    expect(
      screen.getByText("Free GPUs, Cloud VMs & Dataset Storage for Scientists")
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Where is your institution?"), {
      target: { value: "canada" },
    });
    expect(
      screen.getByText(/Neuroscience Gateway \(NSG-R\) & NEMAR/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/EBRAINS Research Infrastructure/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/DRAC Arbutus Cloud — Rapid Access Service/i)
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getAllByText("Draft technical justification for my pipeline")[0]!
    );
    expect(
      screen.getByDisplayValue(/Technical Justification: This project runs a/i)
    ).toBeInTheDocument();
  }, 20_000);

  it("falls back smoothly to localized Guided Co-Pilot buttons when bt-ops returns 404 on /lab/brainstorm", async () => {
    const failingClient = makeClient();
    failingClient.post = vi.fn((path: string) => {
      if (path === "lab/brainstorm") {
        return Promise.reject(new Error("404 Not Found")) as never;
      }
      return Promise.resolve({}) as never;
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const setStage = vi.fn();
    const setTab = vi.fn();
    const setExperiment = vi.fn();

    render(
      <IntlEn>
        <QueryClientProvider client={queryClient}>
          <StudioStateProvider
            value={{
              env: "dev",
              client: failingClient,
              options: MOCK_OPTIONS,
              experiment: defaultExperiment(),
              setExperiment,
              stage: "setup",
              setStage,
              tab: "canvas",
              setTab,
              runId: null,
              setRunId: vi.fn(),
              run: undefined,
              runs: [],
              submit: vi.fn(),
              submitting: false,
              submitError: null,
              savedId: null,
              savedOnServer: false,
              saving: false,
              dirty: false,
              save: vi.fn(),
              openExperiment: vi.fn(),
              saved: [],
              removeSaved: vi.fn(),
            }}
          >
            <StudioShell />
          </StudioStateProvider>
        </QueryClientProvider>
      </IntlEn>
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Start an experiment" })
    );

    // Greeting & goal buttons appear with zero error banner!
    expect(
      await screen.findByText(/what do you want to understand or prove/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Something went wrong/i)).not.toBeInTheDocument();

    // Stage 1: Pick brain waves goal -> Stage 2 asks personalized cohort & contact quality
    fireEvent.click(
      screen.getByRole("button", {
        name: "Attention, calm & focus brain waves",
      })
    );
    expect(
      await screen.findByText(/which recordings should we include/i)
    ).toBeInTheDocument();

    // Stage 2: Pick cohort quality -> Stage 3 asks comparison design
    fireEvent.click(
      screen.getByRole("button", {
        name: "Include internal test recordings",
      })
    );
    expect(
      await screen.findByText(/what are you comparing/i)
    ).toBeInTheDocument();

    // Stage 3: Pick Paired A/B -> Stage 4 asks signal cleaning care
    fireEvent.click(
      screen.getByRole("button", { name: "Two conditions, same people" })
    );
    expect(
      await screen.findByText(/handle eye blinks, muscle tension/i)
    ).toBeInTheDocument();

    // Stage 4: Pick gentle raw cleaning -> Stage 5 asks proof style
    fireEvent.click(
      screen.getByRole("button", {
        name: "Gentle raw cleaning (removes hum & eye blinks)",
      })
    );
    expect(
      await screen.findByText(/what kind of statistical or recognition proof/i)
    ).toBeInTheDocument();

    // Stage 5: Pick proof style -> proposes plain-language pipeline WITH live variation controls!
    fireEvent.click(
      screen.getByRole("button", {
        name: "Group & within-person p-values + effect sizes",
      })
    );
    expect(
      await screen.findByText("Your pipeline is ready")
    ).toBeInTheDocument();
    expect(screen.queryByText(/scalp map/i)).not.toBeInTheDocument();
    expect(screen.getByText("Personalize variations")).toBeInTheDocument();

    // Modify variation live right inside the proposal card (switch proof to nonlinear ML recognition)
    fireEvent.click(
      screen.getByRole("button", {
        name: "Task recognition % with nonlinear ML (SVM & Forest)",
      })
    );
    expect(screen.getByText("Decode A vs B")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open on canvas" }));
    expect(setStage).toHaveBeenCalledWith("workspace");
    expect(setTab).toHaveBeenCalledWith("canvas");
  });

  it("exposes visible Data Source root, collapsible Study Design Pill, BFM mismatch advisory + REVE preset, and 3-tier Inspector", () => {
    render(<Harness initialTab="canvas" />);

    // Visible Data Source root card on the DAG canvas
    expect(screen.getByText("Data source")).toBeInTheDocument();
    expect(screen.getByText("24 recordings")).toBeInTheDocument();

    // Compact tailored study summary pill expands inline Question Bar on "Edit design"
    expect(
      screen.getByText(/baseline vs gonogo · Block kind · Recording block/)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit design" }));
    expect(screen.getByText("Question")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Compare A vs B")).toBeInTheDocument();

    // 3-tier Inspector tabs (Essentials / Advanced / Guide)
    expect(
      screen.getByRole("button", { name: "Essentials" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Advanced \(\d+\)/ })
    ).toBeInTheDocument();

    // Apply Brain Trails 1-45 Hz cleaning preset first -> opens Cut lane recommendation ("Sliding windows")
    const presetSelect = screen.getByLabelText("Cleaning preset…");
    fireEvent.change(presetSelect, { target: { value: "brain_trails" } });

    expect(screen.getByText("Cut")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("palette-window"));

    // Add REVE (Petrus) BFM card -> auto-wires live to `win` & triggers bandpass + 10 s window advisory!
    const bfmCard = screen.getByRole("button", { name: /REVE \(Petrus\)/i });
    fireEvent.click(bfmCard);

    expect(screen.getByText(/Live re-embedding active/i)).toBeInTheDocument();
    expect(
      screen.getAllByText(/Bandpass differs from pretraining:/i).length
    ).toBe(2);

    // Clicking "Match REVE preset" updates upstream preprocess to 0.5-95 Hz & window to 10 s, resolving all mismatches!
    fireEvent.click(screen.getByRole("button", { name: "Match REVE preset" }));
    expect(
      screen.queryByText(/Bandpass differs from pretraining:/i)
    ).not.toBeInTheDocument();

    // Expand Canvas cards (`▾ Card details`) & preview random cohort sample journey (`Preview sample flow`)
    expect(screen.getByText("Cohort sample journey")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Preview sample flow"));
    expect(screen.getByTestId("sample-journey-strip")).toBeInTheDocument();
    expect(
      screen.getByText("Task sample · Frontal Theta + Blink")
    ).toBeInTheDocument();
    expect(screen.getAllByText("IN:").length).toBeGreaterThan(0);
    expect(screen.getAllByText("OUT:").length).toBeGreaterThan(0);

    // Directional navigation pad + zoom controls + mobile touch pan-over-card without moving the card
    const svg = screen
      .getByTestId("pipeline-canvas")
      .querySelector("svg") as SVGSVGElement;
    const initialVb = svg.getAttribute("viewBox");
    fireEvent.click(screen.getByLabelText("Pan down"));
    expect(svg.getAttribute("viewBox")).not.toBe(initialVb);
    fireEvent.click(screen.getByTestId("dock-zoom-in"));
    expect(screen.getAllByText("115%").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByLabelText("Center and fit pipeline"));
    expect(svg.getAttribute("viewBox")).toBe(initialVb);

    const firstStepNode = screen.getByTestId("node-prep");
    const origTransform = firstStepNode.getAttribute("transform");
    fireEvent.pointerDown(firstStepNode, {
      pointerId: 7,
      pointerType: "touch",
      clientX: 120,
      clientY: 200,
    });
    fireEvent.pointerMove(svg, {
      pointerId: 7,
      pointerType: "touch",
      clientX: 120,
      clientY: 120,
    });
    fireEvent.pointerUp(svg, {
      pointerId: 7,
      pointerType: "touch",
      clientX: 120,
      clientY: 120,
    });
    // Card stays in place on touch drag while the canvas camera viewBox pans!
    expect(firstStepNode.getAttribute("transform")).toBe(origTransform);
    expect(svg.getAttribute("viewBox")).not.toBe(initialVb);

    // Focus Mode: both Steps palette and Step Inspector collapse cleanly to maximize canvas space
    fireEvent.click(screen.getByLabelText("Hide steps panel"));
    fireEvent.click(screen.getByLabelText("Hide inspector"));
    expect(screen.getByText("+ Steps")).toBeInTheDocument();
    expect(screen.getByText("Inspector")).toBeInTheDocument();
  }, 20_000);

  it("renders complete publication Visualizations (KPIs, Head Chord, ROC & Null, Feature Importance, Correlation Heatmap, Probe)", () => {
    const doneRun = {
      id: "run-done-1",
      title: "Resting vs Go/No-Go",
      status: "done",
      created_at: "2026-12-26T12:00:00Z",
      created_by_email: "researcher@braintrails.online",
      config: defaultExperiment(),
      result: RICH_RESULT,
    } as unknown as LabRun;

    render(<Harness initialTab="figures" initialRun={doneRun} />);

    // Executive KPI strip
    expect(screen.getByText("Participants")).toBeInTheDocument();
    expect(screen.getByText("1,440")).toBeInTheDocument();
    expect(screen.getAllByText("0.842").length).toBeGreaterThan(0);

    // Newly built publication figures
    expect(
      screen.getByText(/Head synchrony network · wpli · alpha/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText("Cross-validated ROC curves & null benchmarks")
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Top decoding features · clf/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText("Correlation heatmap (pearson)")
    ).toBeInTheDocument();

    // Studio Dark / Journal White toggle and 3x PNG export buttons on every figure card
    const darkButtons = screen.getAllByRole("button", { name: "Studio dark" });
    expect(darkButtons.length).toBeGreaterThan(0);
    fireEvent.click(darkButtons[0]!);
    expect(
      screen.getAllByRole("button", { name: "Journal white" }).length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByRole("button", { name: "Export 3× PNG" }).length
    ).toBeGreaterThan(0);
  });

  it("filters Hypothesis tables by significance and renders Correlation Matrix, Decoding exports, and Unit Data Explorer", () => {
    const doneRun = {
      id: "run-done-1",
      title: "Resting vs Go/No-Go",
      status: "done",
      created_at: "2026-12-26T12:00:00Z",
      created_by_email: "researcher@braintrails.online",
      config: defaultExperiment(),
      result: RICH_RESULT,
    } as unknown as LabRun;

    render(<Harness initialTab="tables" initialRun={doneRun} />);

    const hypHeading = screen.getByText("Hypothesis tests");
    const hypSection = hypHeading.closest("section")!;
    expect(within(hypSection).getByText("spec.alpha")).toBeInTheDocument();
    expect(within(hypSection).getByText("noise_metric")).toBeInTheDocument();

    // Toggle "Significant only (q < .05)" -> hides noise_metric while keeping spec.alpha
    fireEvent.click(screen.getByLabelText("Significant only (q < .05)"));
    expect(within(hypSection).getByText("spec.alpha")).toBeInTheDocument();
    expect(
      within(hypSection).queryByText("noise_metric")
    ).not.toBeInTheDocument();

    // Correlation Matrix table & Pseudonymised Unit Data Explorer
    expect(
      screen.getByText("Correlation & partial-correlation matrix")
    ).toBeInTheDocument();
    expect(screen.getAllByText("p01").length).toBe(2);
  });
});
