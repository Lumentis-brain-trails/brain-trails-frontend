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
  type ArchiveCsvDictionary,
  type ArchiveDetail,
  type ArchivePerson,
  type ArchivePersonFacts,
  type ArchiveRecording,
  type ArchiveRecordingFacts,
  OpsRequestError,
} from "@console/lib/client";
import { EegArchiveApp } from "../EegArchiveApp";

const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/apps/eeg-archive",
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const get = vi.fn();
const page = vi.fn();
const file = vi.fn();
vi.mock("@console/lib/client", async (orig) => {
  const real = await orig<typeof import("@console/lib/client")>();
  const client = {
    get: (path: string) => get(path),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    page: (path: string) => page(path),
    file: (path: string) => file(path),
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
  blocks: ["Eyes closed"],
  quality: "good",
  derivatives: { raw: true, clean: true, reve: true, features: true },
};

const DETAIL: ArchiveDetail = {
  recording: ROW,
  channels: ["TP9"],
  blocks: [],
  superseded: [],
  quality: null,
  n_windows: 0,
  window_s: null,
  step_s: null,
  embedder: null,
  cleaner: null,
  has_timeline: false,
  signals: false,
  reason: "no bucket",
};

const GLOSSARY = [
  {
    key: "rel_alpha",
    group: "power",
    label: "Relative alpha power (8-13 Hz)",
    unit: "share 0-1",
    meaning: "The alpha band's share of the 1-45 Hz power.",
    across_recordings: true,
  },
  {
    key: "d_prime",
    group: "behaviour",
    label: "Sensitivity d'",
    unit: "z units",
    meaning: "How well go and no-go trials were told apart.",
    across_recordings: true,
  },
];

const RECORDING_FACTS: ArchiveRecordingFacts = {
  sheet: {
    format: "brain-trails/recording-facts@1",
    env: "dev",
    recording: {
      key: REC,
      person_key: PERSON,
      session: 2,
      day: 7,
      month: "2026-12",
      status: "done",
      duration_s: 160,
      device: "Muse 2",
      age_band: "25-34",
      sex: "female",
      protocol: "Evidence protocol",
      has_protocol: true,
    },
    quality: null,
    processing: {
      channels: ["TP9"],
      cleaner: "classic:1",
      embedder: "reve:1",
      window_s: 4,
      step_s: 1,
      n_windows: 157,
    },
    derivatives: [{ name: "raw", present: true, meaning: "the signal" }],
    blocks: [
      {
        index: 1,
        label: "Go/no-go",
        kind: "gonogo",
        t_start_s: 80,
        t_end_s: 160,
        duration_s: 80,
        measures: [
          {
            key: "d_prime",
            group: "behaviour",
            value: 1.0567,
            unit: "z units",
          },
          { key: "rel_alpha", group: "power", value: 0.2, unit: "share 0-1" },
        ],
        flags: ["few_trials"],
      },
    ],
    superseded_blocks: 1,
    glossary: GLOSSARY,
    flags: [
      { flag: "few_trials", meaning: "fewer trials than the scores need" },
    ],
    notes: ["No number here is a diagnosis."],
  },
  markdown: `# Recording fact sheet \`${REC}\`\n`,
};

const PERSON_FACTS: ArchivePersonFacts = {
  sheet: {
    format: "brain-trails/person-facts@1",
    env: "dev",
    person: {
      person_key: PERSON,
      age_band: "25-34",
      sex: "female",
      devices: ["Muse 2"],
      first_month: "2026-12",
      last_month: "2026-12",
      n_recordings: 2,
      span_days: 7,
    },
    recordings: [],
    trends: [
      {
        block: "Eyes closed",
        measure: "rel_alpha",
        unit: "share 0-1",
        n: 2,
        points: [
          { session: 1, day: 0, value: 0.2 },
          { session: 2, day: 7, value: 0.4 },
        ],
        first: 0.2,
        last: 0.4,
        change: 0.2,
        min: 0.2,
        max: 0.4,
        slope_per_week: null,
      },
    ],
    glossary: GLOSSARY.slice(0, 1),
    notes: ["Dynamics never trend."],
  },
  markdown: `# Person fact sheet \`${PERSON}\`\n`,
};

const PERSON_PAGE: ArchivePerson = {
  person_key: PERSON,
  age_band: "25-34",
  sex: "female",
  devices: ["Muse 2"],
  first_month: "2026-12",
  last_month: "2026-12",
  recordings: [{ ...ROW, day: 0 }],
};

const DICTIONARY: ArchiveCsvDictionary = {
  format: "brain-trails/recording-facts@1",
  columns: [
    { name: "recording_key", type: "string", unit: "", meaning: "Key | id." },
    { name: "rel_alpha", type: "number", unit: "share 0-1", meaning: "Alpha." },
  ],
  notes: ["One row per block."],
};

const saved: { name: string; type: string }[] = [];

function renderIn(Intl: typeof IntlEn = IntlEn) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <Intl>
      <QueryClientProvider client={client}>
        <EnvProvider env="prod" home="dev">
          <EegArchiveApp semver="1.1.0" />
        </EnvProvider>
      </QueryClientProvider>
    </Intl>
  );
}

beforeEach(() => {
  nav.search = "";
  saved.length = 0;
  get.mockImplementation((path: string) => {
    if (path === "archive/options") return Promise.reject(new Error("off"));
    if (path === "archive/dictionary") return Promise.resolve(DICTIONARY);
    if (path.endsWith("/facts"))
      return Promise.resolve(
        path.startsWith("archive/people/") ? PERSON_FACTS : RECORDING_FACTS
      );
    if (path.startsWith("archive/people/")) return Promise.resolve(PERSON_PAGE);
    return Promise.resolve(DETAIL);
  });
  page.mockResolvedValue({ items: [ROW], next: null });
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: (blob: Blob) => {
      saved.push({ name: "", type: blob.type });
      return "blob:x";
    },
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement
  ) {
    saved[saved.length - 1].name = this.download;
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("a recording's fact sheet opens on request, reads plainly, copies and downloads", async () => {
  nav.search = `recording=${REC}`;
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  renderIn();
  fireEvent.click(await screen.findByText("Show fact sheet"));
  expect(get).toHaveBeenCalledWith(`archive/recordings/${REC}/facts`);
  expect(
    await screen.findByText(
      "Session 2, day 7 since this person's first recording. 1 repeated attempt left out."
    )
  ).toBeTruthy();
  expect(screen.getByText("1. Go/no-go")).toBeTruthy();
  // groups in their order, labels from the glossary, values with their units
  const labels = screen.getAllByRole("columnheader").map((h) => h.textContent);
  expect(labels.indexOf("Band power")).toBeLessThan(
    labels.indexOf("Behaviour")
  );
  expect(screen.getAllByText("Sensitivity d'").length).toBe(2);
  expect(screen.getByText("1.057")).toBeTruthy();
  expect(screen.getByText("20.0 %")).toBeTruthy();
  expect(screen.getByText("fewer trials than the scores need")).toBeTruthy();
  expect(screen.getByText("No number here is a diagnosis.")).toBeTruthy();

  fireEvent.click(screen.getByText("Copy Markdown"));
  expect(writeText).toHaveBeenCalledWith(RECORDING_FACTS.markdown);
  expect(await screen.findByText("Copied")).toBeTruthy();
  fireEvent.click(screen.getByText("Download Markdown"));
  fireEvent.click(screen.getByText("Download JSON"));
  expect(saved).toEqual([
    {
      name: `fact-sheet-prod-recording-${REC}.md`,
      type: "text/markdown;charset=utf-8",
    },
    { name: `fact-sheet-prod-recording-${REC}.json`, type: "application/json" },
  ]);
});

test("a person's fact sheet shows each measure's trend, in Italian too", async () => {
  nav.search = `person=${PERSON}`;
  renderIn(IntlIt);
  fireEvent.click(await screen.findByText("Mostra la scheda"));
  expect(get).toHaveBeenCalledWith(`archive/people/${PERSON}/facts`);
  expect(await screen.findByText("2 registrazioni in 7 giorni.")).toBeTruthy();
  expect(screen.getAllByText("Relative alpha power (8-13 Hz)").length).toBe(2);
  expect(screen.getByText("+20.0 pts")).toBeTruthy();
  expect(screen.getByText("40.0 %")).toBeTruthy();
  fireEvent.click(screen.getByText("Nascondi"));
  expect(screen.queryByText("+20.0 pts")).toBeNull();
});

test("a fact sheet that cannot be read says why", async () => {
  nav.search = `recording=${REC}`;
  get.mockImplementation((path: string) =>
    path.endsWith("/facts")
      ? Promise.reject(new OpsRequestError(404, "no_recording", "gone"))
      : Promise.resolve(DETAIL)
  );
  renderIn();
  fireEvent.click(await screen.findByText("Show fact sheet"));
  expect(
    await screen.findByText(
      "No archived recording has this key here (keys differ per environment)."
    )
  ).toBeTruthy();
});

test("the list downloads its selection as CSV and the dictionary as Markdown", async () => {
  file.mockResolvedValue({
    text: "a\n",
    filename: "eeg-archive-prod-blocks.csv",
  });
  renderIn();
  await screen.findByText(REC);
  fireEvent.change(screen.getByLabelText("REVE embeddings"), {
    target: { value: "yes" },
  });
  fireEvent.click(screen.getByText("Download CSV"));
  await waitFor(() =>
    expect(file).toHaveBeenCalledWith("archive/blocks.csv?has_reve=true")
  );
  await waitFor(() => expect(saved.length).toBe(1));
  fireEvent.click(screen.getByText("Data dictionary"));
  await waitFor(() => expect(saved.length).toBe(2));
  expect(saved).toEqual([
    { name: "eeg-archive-prod-blocks.csv", type: "text/csv;charset=utf-8" },
    {
      name: "eeg-archive-blocks-dictionary.md",
      type: "text/markdown;charset=utf-8",
    },
  ]);

  file.mockRejectedValueOnce(
    new OpsRequestError(413, "too_many_recordings", "many")
  );
  fireEvent.click(screen.getByText("Download CSV"));
  expect(
    await screen.findByText(
      "More recordings than one CSV holds: narrow the filters."
    )
  ).toBeTruthy();
});
