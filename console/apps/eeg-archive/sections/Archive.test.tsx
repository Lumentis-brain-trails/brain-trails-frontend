import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { EnvProvider } from "@console/components/env";
import { IntlEn, IntlIt } from "@console/i18n/testing";
import {
  type ArchiveDetail,
  type ArchiveOptions,
  type ArchivePerson,
  type ArchiveRecording,
  type ArchiveSignal,
  type ArchiveTrail,
  OpsRequestError,
} from "@console/lib/client";
import { EegArchiveApp } from "../EegArchiveApp";

const nav = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  search: "",
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
  usePathname: () => "/apps/eeg-archive",
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const get = vi.fn();
const page = vi.fn();
vi.mock("@console/lib/client", async (orig) => {
  const real = await orig<typeof import("@console/lib/client")>();
  const client = {
    get: (path: string) => get(path),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    page: (path: string) => page(path),
  };
  return { ...real, ops: client, opsIn: () => client };
});

const REC = "0123456789abcdef";
const PERSON = "fedcba9876543210";

const ROW: ArchiveRecording = {
  key: REC,
  person_key: PERSON,
  month: "2026-12",
  status: "done",
  duration_s: 160,
  device: "Muse 2",
  age_band: "25-34",
  sex: "female",
  protocol: "Evidence protocol",
  protocol_shared: true,
  has_protocol: true,
  blocks: ["Eyes closed", "Task"],
  quality: "good",
  derivatives: { raw: true, clean: true, reve: true, features: false },
};

const OPTIONS: ArchiveOptions = {
  env: "dev",
  signals: true,
  reason: null,
  recordings: 12,
  people: 5,
  protocols: [{ value: "p1", label: "Evidence protocol", recordings: 9 }],
  devices: [{ value: "Muse 2", label: null, recordings: 12 }],
  qualities: [{ value: "good", label: null, recordings: 10 }],
  caps: {
    max_span_s: 600,
    max_points: 4000,
    max_markers: 2000,
    max_trail: 20000,
    max_page: 200,
  },
};

const BLOCKS = [
  { kind: "baseline", label: "Eyes closed", t_start_s: 0, t_end_s: 80 },
  { kind: "gonogo", label: "Task", t_start_s: 80, t_end_s: 160 },
];

const DETAIL: ArchiveDetail = {
  recording: ROW,
  channels: ["TP9", "AF7"],
  blocks: BLOCKS,
  superseded: [{ kind: "gonogo", label: "Retry", t_start_s: 0, t_end_s: 10 }],
  quality: {
    verdict: "good",
    good_contact: 0.9,
    good_contact_by_channel: { AF7: 0.95 },
    artefact: 0.1,
    gap_count: 1,
    gap_s: 2,
    gap_share: 0.0125,
    n_windows: 157,
  },
  n_windows: 157,
  window_s: 4,
  step_s: 1,
  embedder: "reve:1",
  cleaner: "classic:1",
  has_timeline: true,
  signals: true,
  reason: null,
};

const SIGNAL: ArchiveSignal = {
  start_s: 0,
  end_s: 30,
  duration_s: 160,
  sfreq: 200,
  channels: ["TP9", "AF7"],
  t: [0, 10, 20],
  raw: [
    [800, 820, 790],
    [810, null, 805],
  ],
  clean: [
    [0, 20, -10],
    [10, 5, 5],
  ],
  clean_missing: false,
  downsampled: true,
  step_s: 0.0075,
  markers: [{ t: 10, type: "stimulus" }],
  markers_truncated: false,
};

const TRAIL: ArchiveTrail = {
  embedder: "reve:1",
  dim: 512,
  n_windows: 3,
  thinned: false,
  explained: [0.61, 0.12],
  blocks: BLOCKS,
  t: [0, 1, 90],
  x: [0, 1, 2],
  y: [1, 0, 1],
  block: [0, 0, 1],
  trial: [null, null, "cargo_pressed"],
};

const PERSON_PAGE: ArchivePerson = {
  person_key: PERSON,
  age_band: "25-34",
  sex: "female",
  devices: ["Muse 2"],
  first_month: "2026-11",
  last_month: "2026-12",
  recordings: [
    { ...ROW, key: "aaaaaaaaaaaaaaaa", month: "2026-11", day: 0 },
    { ...ROW, day: 7 },
  ],
};

function renderIn(Intl: typeof IntlEn = IntlEn) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <Intl>
      <QueryClientProvider client={client}>
        <EnvProvider env="dev" home="dev">
          <EegArchiveApp semver="1.0.0" />
        </EnvProvider>
      </QueryClientProvider>
    </Intl>
  );
}

beforeEach(() => {
  nav.search = "";
  get.mockImplementation((path: string) => {
    if (path === "archive/options") return Promise.resolve(OPTIONS);
    if (path.endsWith("/trail")) return Promise.resolve(TRAIL);
    if (path.includes("/signal")) return Promise.resolve(SIGNAL);
    if (path.startsWith("archive/people/")) return Promise.resolve(PERSON_PAGE);
    return Promise.resolve(DETAIL);
  });
  page.mockResolvedValue({ items: [ROW], next: "cursor-2" });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test("the list shows keys, categories and what is stored, and pages on", async () => {
  renderIn();
  expect(await screen.findByText(REC)).toBeTruthy();
  expect(
    screen.getByText("Dev: 12 recordings of 5 people with research consent.")
  ).toBeTruthy();
  expect(screen.getByText(PERSON)).toBeTruthy();
  expect(screen.getByText("25-34 · female")).toBeTruthy();
  expect(screen.getAllByText("Evidence protocol").length).toBeGreaterThan(0);
  expect(screen.getByText("Eyes closed, Task")).toBeTruthy();
  expect(screen.getByLabelText("REVE embeddings: stored")).toBeTruthy();
  expect(screen.getByLabelText("Band power: missing")).toBeTruthy();
  expect(page).toHaveBeenCalledWith("archive/recordings?limit=50");

  page.mockResolvedValueOnce({
    items: [{ ...ROW, key: "bbbbbbbbbbbbbbbb" }],
    next: null,
  });
  fireEvent.click(screen.getByText("More recordings"));
  expect(await screen.findByText("bbbbbbbbbbbbbbbb")).toBeTruthy();
  expect(page).toHaveBeenLastCalledWith(
    "archive/recordings?limit=50&cursor=cursor-2"
  );
  expect(screen.queryByText("More recordings")).toBeNull();
});

test("a filter reads the list again; a row opens its recording or its person", async () => {
  renderIn();
  await screen.findByText(REC);
  fireEvent.change(screen.getByLabelText("REVE embeddings"), {
    target: { value: "yes" },
  });
  await waitFor(() =>
    expect(page).toHaveBeenLastCalledWith(
      "archive/recordings?has_reve=true&limit=50"
    )
  );
  fireEvent.click(await screen.findByText(REC));
  expect(nav.push).toHaveBeenCalledWith(`/apps/eeg-archive?recording=${REC}`, {
    scroll: false,
  });
  fireEvent.click(screen.getByText(PERSON));
  expect(nav.push).toHaveBeenLastCalledWith(
    `/apps/eeg-archive?person=${PERSON}`,
    { scroll: false }
  );
});

test("an empty environment says so", async () => {
  page.mockResolvedValue({ items: [], next: null });
  renderIn();
  expect(await screen.findByText("No recording here")).toBeTruthy();
});

test("a recording shows its blocks, quality, both signals and its trail", async () => {
  nav.search = `recording=${REC}&env=dev`;
  renderIn();
  expect(await screen.findByText(`Recording ${REC}`)).toBeTruthy();
  expect(screen.getByText("1 attempt that did not count")).toBeTruthy();
  expect(screen.getByText("90%")).toBeTruthy();
  expect(screen.getByText("Good contact, AF7")).toBeTruthy();
  expect(screen.getByText("1 gap, 2 s (1%)")).toBeTruthy();
  expect(screen.getByText("157 of 4 s every 1 s")).toBeTruthy();
  expect(
    await screen.findByRole("img", {
      name: "Raw (standardised) signal, one lane per channel",
    })
  ).toBeTruthy();
  expect(
    screen.getByRole("img", { name: "Clean signal, one lane per channel" })
  ).toBeTruthy();
  expect(screen.getByText(/1 marker/)).toBeTruthy();
  expect(get).toHaveBeenCalledWith(
    `archive/recordings/${REC}/signal?start=0&duration=30&points=2000`
  );
  expect(await screen.findByText("REVE trail")).toBeTruthy();
  expect(screen.getByText("61% · 12%")).toBeTruthy();
  // by block, then by trial
  expect(screen.getAllByText("Eyes closed").length).toBeGreaterThan(1);
  fireEvent.click(screen.getByRole("radio", { name: "Trial" }));
  expect(await screen.findByText("cargo_pressed")).toBeTruthy();

  fireEvent.click(screen.getByText("Later"));
  await waitFor(() =>
    expect(get).toHaveBeenCalledWith(
      `archive/recordings/${REC}/signal?start=30&duration=30&points=2000`
    )
  );
  fireEvent.click(screen.getByText("All recordings"));
  expect(nav.push).toHaveBeenLastCalledWith("/apps/eeg-archive?env=dev", {
    scroll: false,
  });
});

test("a recording without a stored clean signal or embeddings says what is missing", async () => {
  nav.search = `recording=${REC}`;
  get.mockImplementation((path: string) => {
    if (path.endsWith("/trail"))
      return Promise.reject(new OpsRequestError(409, "no_embeddings", "gone"));
    if (path.includes("/signal"))
      return Promise.resolve({ ...SIGNAL, clean: null, clean_missing: true });
    return Promise.resolve(DETAIL);
  });
  renderIn();
  expect(
    await screen.findByText("No cleaned signal is stored for this recording.")
  ).toBeTruthy();
  expect(
    await screen.findByText("This recording has no stored embeddings.")
  ).toBeTruthy();
});

test("without the bucket, a recording shows its row and no signal", async () => {
  nav.search = `recording=${REC}`;
  get.mockResolvedValue({ ...DETAIL, signals: false, reason: "no bucket" });
  renderIn();
  expect(
    await screen.findByText(
      "This console cannot read this environment's bucket yet, so the signal and the trail are not shown."
    )
  ).toBeTruthy();
  expect(get).toHaveBeenCalledTimes(1);
});

test("an unknown key is a named error", async () => {
  nav.search = `recording=${REC}`;
  get.mockRejectedValue(new OpsRequestError(404, "no_recording", "none"));
  renderIn();
  expect(
    await screen.findByText(
      "No archived recording has this key here (keys differ per environment)."
    )
  ).toBeTruthy();
});

test("a person shows their recordings by day, in Italian too", async () => {
  nav.search = `person=${PERSON}`;
  renderIn(IntlIt);
  expect(await screen.findByText(`Persona ${PERSON}`)).toBeTruthy();
  expect(screen.getByText("Giorno 0")).toBeTruthy();
  expect(screen.getByText("Giorno 7")).toBeTruthy();
  expect(screen.getByText("2026-11 – 2026-12")).toBeTruthy();
  fireEvent.click(screen.getByText("Giorno 7"));
  expect(nav.push).toHaveBeenCalledWith(`/apps/eeg-archive?recording=${REC}`, {
    scroll: false,
  });
});

test("a key that is not one is ignored: the list shows", async () => {
  nav.search = "recording=../../etc";
  renderIn();
  expect(await screen.findByText(REC)).toBeTruthy();
});
