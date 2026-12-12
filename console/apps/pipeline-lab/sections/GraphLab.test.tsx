import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { IntlEn } from "@console/i18n/testing";
import type {
  LabGraphResult,
  LabGroupGraph,
  LabProbeResult,
  LabRun,
  LabSample,
} from "@console/lib/client";
import { defaultForm } from "../lib/lab";
import { ExperimentForm } from "./ExperimentForm";
import { RunList } from "./RunList";
import { RunView } from "./RunView";

const get = vi.fn();
const post = vi.fn();
vi.mock("@console/lib/client", async (orig) => {
  const real = await orig<typeof import("@console/lib/client")>();
  const client = {
    get: (path: string) => get(path),
    post: (path: string, body?: unknown) => post(path, body),
    put: vi.fn(),
    delete: vi.fn(),
    page: vi.fn(),
  };
  return { ...real, ops: client, opsIn: () => client };
});

const RUN_ID = "0b6c1f0e-8a52-4bb2-9d0b-3c4c8f9f1a11";
const PROBE_ID = "1b6c1f0e-8a52-4bb2-9d0b-3c4c8f9f1a12";

const SUMMARY = {
  n_recordings: 4,
  n_people: 2,
  n_windows: 400,
  embedder: "reve:1",
  dim: 512,
  reduced_dim: 8,
  date_first: null,
  date_last: null,
  data_fingerprint: "f00d",
  skipped: {},
  labels: [
    { label: "A", windows: 200, people: 2 },
    { label: "B", windows: 200, people: 2 },
  ],
};

const COVER: LabGroupGraph = {
  step: "graph",
  group: "run",
  epsilon: 1.2,
  x: [0, 1, 2],
  y: [0, 1, 0],
  mass: [10, 20, 5],
  labels: [{ A: 10 }, { B: 20 }, { A: 5 }],
  edges: [[0, 1] as [number, number]],
};

const sample = (id: string, colour: number, ball: number): LabSample => ({
  id,
  colour,
  person: "aa11bb22",
  session: 1,
  block: 2,
  block_name: "Task",
  label: "B",
  unit: 0,
  steps: {
    petrus: { dim: 512, values: [0.1, 0.2], norm: 3 },
    reduce: { group: "run", xy: [0.5, 1], dim: 8 },
    graph: { group: "run", ball, xy: [1, 1], distance_over_radius: 0.4 },
    nm: { unit: 0, entropy: 1.5 },
  },
});

const GRAPH_RESULT: LabGraphResult = {
  version: 2,
  unit: "recording_block",
  summary: SUMMARY,
  timing: { load: 1 },
  variants: [
    {
      name: "",
      overrides: {},
      columns: [
        { name: "nm.entropy", step: "nm", value: "entropy", scope: "run" },
      ],
      rows: [
        {
          person: "aa11bb22",
          session: 1,
          block: 2,
          block_name: "Task",
          label: "B",
          n_windows: 100,
          values: [1.5],
        },
      ],
      scores: [{ name: "ab.auc_new_person", value: 0.81 }],
      observations: [
        {
          name: "ab.auc_shuffled_new_person",
          value: 0.5,
          status: "passed",
          detail: {},
        },
      ],
      view: null,
      samples: [sample("W00000A1", 1, 0), sample("W00000B2", 2, 1)],
      graphs: [COVER],
    },
  ],
};

const GRAPH_CONFIG = {
  version: 2 as const,
  title: "Rest vs task",
  project: "Alpha",
  unit: "recording_block" as const,
  steps: [
    { id: "petrus", kind: "encode" as const, model: "petrus" as const },
    {
      id: "reduce",
      kind: "reduce" as const,
      input: "petrus",
      scope: "run" as const,
      variance: 0.9,
    },
    {
      id: "graph",
      kind: "graph" as const,
      input: "reduce",
      epsilon: null,
      scale: 1,
    },
    {
      id: "nm",
      kind: "neurometrics" as const,
      input: "graph",
      measures: ["entropy" as const],
      fit: "full" as const,
    },
  ],
};

const PROBE_RESULT: LabProbeResult = {
  kind: "probe",
  parent: RUN_ID,
  step: "graph",
  param: "scale",
  same_data: false,
  summary: SUMMARY,
  timing: {},
  stops: [
    { value: 0.5, error: "eps_too_small" },
    {
      value: 1,
      shape: { n_nodes: 3 },
      measures: { "nm.entropy": { A: 1.2, B: 1.6 } },
      differences: {
        "nm.entropy": { mean: -0.4, people: 2, share_positive: 0 },
      },
      graph: COVER,
      samples: { W00000A1: { group: "run", ball: 0 } },
    },
    {
      value: 2,
      shape: { n_nodes: 2 },
      measures: { "nm.entropy": { A: 1.1, B: 1.3 } },
      graph: COVER,
      samples: {},
    },
  ],
};

const OPTIONS = {
  env: "dev",
  available: true,
  reason: null,
  recordings: 10,
  people: 4,
  research_recordings: 10,
  date_first: null,
  date_last: null,
  protocols: [],
  block_kinds: [],
  block_labels: [],
  trial_labels: [],
  task_labels: [],
  context_items: [],
  devices: [],
  sexes: [],
  age_bands: [],
  qualities: [],
  reductions: ["pca"],
  unavailable_reductions: [],
  caps: {
    max_recordings: 200,
    max_windows: 1000,
    max_windows_per_person: 100,
    points: 1000,
    max_nodes: 300,
    time_limit_s: 600,
  },
};

function run(extra: Partial<LabRun> = {}): LabRun {
  return {
    id: RUN_ID,
    env: "dev",
    title: "Rest vs task",
    status: "done",
    kind: "experiment",
    project: "Alpha",
    parent_id: null,
    config: GRAPH_CONFIG,
    config_hash: "c0ffee00c0ffee00c0ffee00",
    rerun_of: null,
    created_by: "core@example.com",
    created_at: new Date().toISOString(),
    started_at: null,
    finished_at: null,
    error: null,
    result: GRAPH_RESULT,
    ...extra,
  } as LabRun;
}

const PROBE_RUN = run({
  id: PROBE_ID,
  kind: "probe",
  parent_id: RUN_ID,
  config: {
    kind: "probe",
    parent: RUN_ID,
    step: "graph",
    param: "scale",
    title: "Probe graph.scale",
  },
  result: PROBE_RESULT,
});

function renderIn(node: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <IntlEn>
      <QueryClientProvider client={client}>{node}</QueryClientProvider>
    </IntlEn>
  );
}

beforeEach(() => {
  get.mockImplementation((path: string) =>
    Promise.resolve(path.includes(PROBE_ID) ? PROBE_RUN : run())
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test("a graph run follows one window step by step, and another one on request", async () => {
  const onOpen = vi.fn();
  const onCopy = vi.fn();
  renderIn(
    <RunView runId={RUN_ID} onBack={vi.fn()} onOpen={onOpen} onCopy={onCopy} />
  );
  expect(await screen.findByText("Followed samples")).toBeTruthy();
  // every graph step's cover stands in the comparison, a stored step without a method fixed
  expect(screen.getByText("Covers side by side")).toBeTruthy();
  expect(screen.getAllByText("fixed radius").length).toBeGreaterThan(0);
  expect(
    screen
      .getByRole("button", { name: "W00000A1" })
      .getAttribute("aria-pressed")
  ).toBe("true");
  expect(screen.queryByRole("button", { name: "W00000B2" })).toBeNull();
  expect(
    screen.getByText("Person aa11bb22, session 1, block Task, label B")
  ).toBeTruthy();
  expect(screen.getByText("distance_over_radius")).toBeTruthy();
  expect(screen.getAllByTestId("traced-ball")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Another one" }));
  expect(
    screen
      .getByRole("button", { name: "W00000B2" })
      .getAttribute("aria-pressed")
  ).toBe("true");
  expect(screen.getAllByTestId("traced-ball")).toHaveLength(2);
  expect(
    screen.getByRole("button", { name: "All drawn windows shown" })
  ).toHaveProperty("disabled", true);
  expect(screen.getByText("ab.auc_new_person")).toBeTruthy();
  expect(screen.getByText("0.810")).toBeTruthy();
  // a graph run is copied back into the form, steps and all
  fireEvent.click(screen.getByRole("button", { name: "Edit a copy" }));
  expect(onCopy).toHaveBeenCalledWith(GRAPH_CONFIG);

  post.mockResolvedValue(PROBE_RUN);
  fireEvent.click(screen.getByRole("button", { name: "Open sliders" }));
  await waitFor(() => expect(onOpen).toHaveBeenCalledWith(PROBE_ID));
  expect(post).toHaveBeenCalledWith("lab/probes", {
    kind: "probe",
    parent: RUN_ID,
    step: "reduce",
    param: "variance",
    title: "",
  });
});

test("a probe slides between its stops and pins the chosen one", async () => {
  const onOpen = vi.fn();
  renderIn(
    <RunView
      runId={PROBE_ID}
      onBack={vi.fn()}
      onOpen={onOpen}
      onCopy={vi.fn()}
    />
  );
  const slider = await screen.findByRole("slider", { name: "Value of scale" });
  expect(slider.getAttribute("aria-valuetext")).toBe("1");
  expect(
    screen.getByText(/The data changed since the original run/)
  ).toBeTruthy();
  expect(screen.getByText("-0.400")).toBeTruthy();
  expect(screen.getAllByTestId("traced-ball")).toHaveLength(1);
  fireEvent.change(slider, { target: { value: "0" } });
  expect(
    screen.getByText("bt-ops refused this value (eps_too_small).")
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Run with this value" })
  ).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByRole("button", { name: "2" }));
  fireEvent.click(
    screen.getByLabelText("I chose it by looking at how well A and B separate")
  );
  post.mockResolvedValue(run({ id: "2b6c1f0e-8a52-4bb2-9d0b-3c4c8f9f1a13" }));
  fireEvent.click(screen.getByRole("button", { name: "Run with this value" }));
  await waitFor(() =>
    expect(onOpen).toHaveBeenCalledWith("2b6c1f0e-8a52-4bb2-9d0b-3c4c8f9f1a13")
  );
  expect(post).toHaveBeenCalledWith(`lab/runs/${RUN_ID}/pin`, {
    step: "graph",
    param: "scale",
    value: 2,
    probe: null,
    tuned_on_outcome: true,
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Open the run it came from" })
  );
  expect(onOpen).toHaveBeenCalledWith(RUN_ID);
});

test("the run list filters by project", async () => {
  get.mockImplementation((path: string) =>
    Promise.resolve(
      path === "lab/projects"
        ? [{ name: "Alpha", runs: 2, last_at: new Date().toISOString() }]
        : [run(), PROBE_RUN]
    )
  );
  renderIn(<RunList onOpen={vi.fn()} />);
  const picker = await screen.findByRole("combobox", { name: "Project" });
  expect(screen.getAllByText(/Alpha/).length).toBeGreaterThan(1);
  fireEvent.change(picker, { target: { value: "Alpha" } });
  await waitFor(() =>
    expect(get).toHaveBeenCalledWith("lab/runs?project=Alpha")
  );
});

test("the form can run as a step graph that follows windows", async () => {
  get.mockResolvedValue(OPTIONS);
  post.mockResolvedValue(run({ status: "queued", result: null }));
  const onStarted = vi.fn();
  renderIn(
    <ExperimentForm
      initial={{ ...defaultForm(), title: "Explore" }}
      onStarted={onStarted}
    />
  );
  fireEvent.click(
    await screen.findByLabelText("Run as a step graph and follow samples")
  );
  fireEvent.change(screen.getByLabelText(/^Project/), {
    target: { value: "Alpha" },
  });
  fireEvent.change(screen.getByLabelText(/^Windows to follow/), {
    target: { value: "30" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Run the experiment" }));
  expect(screen.getByText("Follow between 0 and 24 windows.")).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/^Windows to follow/), {
    target: { value: "5" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Run the experiment" }));
  await waitFor(() => expect(onStarted).toHaveBeenCalled());
  const [path, body] = post.mock.calls[0];
  expect(path).toBe("lab/runs");
  expect(body).toMatchObject({
    version: 2,
    project: "Alpha",
    trace: { pool: 5 },
  });
});

test("the editor starts from a template, adds and wires steps, and sends them", async () => {
  get.mockResolvedValue(OPTIONS);
  post.mockResolvedValue(run({ status: "queued", result: null }));
  const onStarted = vi.fn();
  renderIn(
    <ExperimentForm
      initial={{
        ...defaultForm(),
        title: "Joined",
        kind: "ab",
        label: "block_kind",
        a: "rest",
        b: "task",
        asGraph: true,
      }}
      onStarted={onStarted}
    />
  );
  // the form's own reduction, graph and metrics give way to the steps
  await screen.findByText("Start from a template");
  expect(screen.queryByText("Graph radius")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: /Petrus beside band power/ })
  );
  expect(
    screen.getByRole("listitem", { name: "Step join, Join" })
  ).toBeTruthy();
  fireEvent.change(screen.getByRole("combobox", { name: "Add a step…" }), {
    target: { value: "graph" },
  });
  const added = screen.getByRole("listitem", { name: "Step graph2, Graph" });
  expect(added).toBeTruthy();
  // a bad id is refused before sending
  const ids = screen.getAllByLabelText("Id");
  fireEvent.change(ids[ids.length - 1], { target: { value: "Graph 2" } });
  fireEvent.click(screen.getByRole("button", { name: "Run the experiment" }));
  expect(
    screen.getByText(
      "An id starts with a lowercase letter and uses lowercase letters, digits and _."
    )
  ).toBeTruthy();
  expect(post).not.toHaveBeenCalled();
  fireEvent.change(screen.getAllByLabelText("Id").at(-1)!, {
    target: { value: "graph_wide" },
  });
  fireEvent.change(
    screen.getAllByLabelText("Scale of the automatic radius").at(-1)!,
    {
      target: { value: "2" },
    }
  );
  fireEvent.click(screen.getByRole("button", { name: "Run the experiment" }));
  await waitFor(() => expect(onStarted).toHaveBeenCalled());
  const [, body] = post.mock.calls[0];
  expect(body.version).toBe(2);
  expect(body.steps.map((s: { id: string }) => s.id)).toEqual([
    "petrus",
    "bands",
    "join",
    "reduce",
    "graph",
    "nm",
    "classical",
    "ab_petrus",
    "ab_joined",
    "graph_wide",
  ]);
  expect(body.steps.at(-1)).toMatchObject({
    kind: "graph",
    input: "reduce",
    scale: 2,
  });
});
