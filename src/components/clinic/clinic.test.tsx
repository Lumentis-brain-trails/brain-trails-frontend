/** The clinic's pages (plan V6, sprints 5 and 8), on answers shaped as the API's. */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import messages from "../../../messages/en.json";
import { ApiRequestError } from "@/lib/api";
import type { Association, Report } from "@/lib/reports";
import type { Subject } from "@/lib/subjects";
import { Associations } from "./Associations";
import { MeasureChart, missingLines } from "./MeasureChart";
import { PatientOverview } from "./PatientOverview";
import { PatientPage } from "./PatientPage";
import { PatientProgram } from "./PatientProgram";
import { PatientSessions } from "./PatientSessions";
import { Reports } from "./Reports";
import { Roster } from "./Roster";

const search = vi.fn(() => new URLSearchParams());
vi.mock("next/navigation", () => ({
  useSearchParams: () => search(),
  usePathname: () => "/patients/p1",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const get = vi.fn();
const send = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => get(p),
    post: (p: string, b: unknown) => send("post", p, b),
    put: (p: string, b: unknown) => send("put", p, b),
    patch: (p: string, b: unknown) => send("patch", p, b),
    delete: (p: string) => send("delete", p),
  },
}));

const t = messages.clinic;

/** Answers by path; anything not named is a 404, as the API would say. */
function answers(by: Record<string, unknown>) {
  get.mockImplementation((path: string) => {
    const key = Object.keys(by).find(
      (k) => path === k || path.startsWith(`${k}?`)
    );
    if (!key)
      return Promise.reject(
        new ApiRequestError(404, { code: "not_found", message: path })
      );
    const value = by[key];
    return value instanceof Error
      ? Promise.reject(value)
      : Promise.resolve(typeof value === "function" ? value() : value);
  });
}

const on = (...features: string[]) => ({
  env: "test",
  version: "x",
  consent_version: "v",
  features: Object.fromEntries(features.map((f) => [f, true])),
});

function show(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </NextIntlClientProvider>
  );
}

function subject(more: Record<string, unknown> = {}): Subject {
  return {
    id: "p1",
    workspace_id: "w1",
    code: "P-1",
    display_name: "Maria Rossi",
    readable: true,
    birth_year: 1950,
    created_at: "2026-10-01T09:00:00Z",
    consent_at: "2026-10-01T09:00:00Z",
    accepted_at: "2026-10-02T09:00:00Z",
    archived_at: null,
    left_at: null,
    headband_stopped_at: null,
    waiting_since: null,
    needs: null,
    needs_acceptance: false,
    has_account: true,
    minor: false,
    sessions: 12,
    last_session_at: null,
    carers: [{ user_id: "u", email: "tom@example.com", you: true }],
    program: null,
    ...more,
  } as unknown as Subject;
}

const program = {
  enrolment_id: "e1",
  program: "calm-path",
  program_title: { en: "The calm path", it: "Il sentiero calmo" },
  program_version: 1,
  source: "carer",
  starts_on: "2026-11-01",
  stage: "core",
  week: 3,
  weeks_total: 52,
  adherence: 0.75,
  sessions_done: 6,
  stopped: false,
  levels: { cucina: 2 },
  targets: { sessions_per_week: null, levels: {} },
  path: [
    { week: 1, due: 3, done: 3 },
    { week: 2, due: 3, done: 1 },
  ],
};
const catalogue = [
  {
    slug: "calm-path",
    title: { en: "The calm path" },
    version: 1,
    sessions_per_week: 3,
    core_weeks: 8,
    weeks_total: 52,
    booster_weeks: [13],
    exercises: ["cucina", "pranzo"],
  },
];

beforeEach(() => {
  get.mockReset();
  send.mockReset();
  send.mockResolvedValue({});
  search.mockReturnValue(new URLSearchParams());
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the roster", () => {
  const rows = [
    subject({
      id: "a",
      needs: "stopped",
      program: {
        due_this_week: 3,
        done_this_week: 0,
        adherence: 0.4,
        week: 5,
        stage: "core",
        last_session_on: null,
      },
    }),
    subject({
      id: "b",
      display_name: "Paolo Verdi",
      needs: "waiting",
      waiting_since: "2026-12-20T08:00:00Z",
    }),
    subject({ id: "c", display_name: "Rosa Neri" }),
  ];

  test("keeps the backend's order and says the reason in words", () => {
    show(<Roster rows={rows} />);
    const lines = screen.getAllByRole("row").slice(1);
    expect(lines.map((r) => r.querySelector("a")?.textContent)).toEqual([
      "Maria Rossi",
      "Paolo Verdi",
      "Rosa Neri",
    ]);
    expect(lines[0].textContent).toContain(t.roster.stopped);
    expect(lines[1].textContent).toContain(t.roster.waiting);
    expect(lines[2].textContent).not.toContain(t.roster.waiting);
  });

  test("a filter keeps one reason, and says when nobody has it", () => {
    show(<Roster rows={rows} />);
    const filters = within(screen.getByRole("group", { name: t.roster.show }));
    fireEvent.click(filters.getByRole("button", { name: /Waiting/ }));
    expect(screen.queryByText("Maria Rossi")).toBeNull();
    expect(screen.getByText("Paolo Verdi")).toBeTruthy();
    fireEvent.click(filters.getByRole("button", { name: /Under half/ }));
    expect(screen.getByText(t.roster.nobody)).toBeTruthy();
  });

  test("of a person followed by somebody else there are a code, counts and dates", () => {
    show(
      <Roster
        rows={[
          subject({
            readable: false,
            display_name: null,
            consent_at: null,
            has_account: false,
          }),
        ]}
      />
    );
    expect(screen.getByText("P-1")).toBeTruthy();
    expect(screen.getByText("tom@example.com")).toBeTruthy();
    expect(screen.getByText(t.roster.rosterOnly)).toBeTruthy();
    // what the row does not know is not said as if it were missing
    expect(screen.queryByText(new RegExp(t.roster.note.account))).toBeNull();
  });
});

describe("a measure over the weeks", () => {
  const point = (day: number, more: object = {}) => ({
    session_id: `s${day}`,
    at: `2026-12-${String(day).padStart(2, "0")}T09:00:00Z`,
    value: 300 + day,
    level: 2,
    ...more,
  });
  const chart = (points: object[], sessions: object[] = []) =>
    show(
      <MeasureChart
        measure={
          {
            key: "game.attraversamento.view_time_ms",
            unit: "ms",
            direction: "lower_is_faster",
            points,
          } as never
        }
        sessions={sessions as never}
        since="2026-12-01T00:00:00Z"
        until="2026-12-23T00:00:00Z"
      />
    );

  test("another level breaks the line, and each line carries its level", () => {
    const { container } = chart([
      point(2),
      point(4),
      point(6, { level: 3 }),
      point(8, { level: 3, measurement: true }),
    ]);
    const lines = [...container.querySelectorAll("polyline")];
    expect(
      lines.map((l) => l.getAttribute("points")!.split(" ").length)
    ).toEqual([2, 1, 1]);
    expect(container.textContent).toContain("levels 2, 3");
    expect(container.querySelectorAll("rect")).toHaveLength(1);
  });

  test("a game played on their own is a point of its own shape, told in words", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const alone = (day: number, id: string) =>
      point(day, { session_id: null, round_id: id, solo: true });
    const { container } = chart([
      point(2),
      alone(3, "own-1"),
      alone(5, "own-2"),
      point(6),
    ]);
    // the same task at the same level: one line through all four
    expect(container.querySelectorAll("polyline")).toHaveLength(1);
    // two discs for the sessions, two diamonds for what was played outside one
    expect(container.querySelectorAll("circle")).toHaveLength(2);
    const diamonds = [...container.querySelectorAll("[data-mark=alone]")];
    expect(diamonds).toHaveLength(2);
    expect(diamonds[0].querySelector("title")?.textContent).toBe(
      `Dec 3, 2026: 303 ms, ${t.chart.alone}`
    );
    expect(container.querySelector("circle title")?.textContent).toBe(
      "Dec 2, 2026: 302 ms"
    );
    // two points without a session are still two: nothing is keyed by a null
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    // and the page's legend says what a diamond is
    expect(t.chart.legend).toMatch(/diamond/);
  });

  test("a missing value leaves a cross and its reason, not a gap nobody explains", () => {
    const missing = (id: string) => ({
      id,
      started_at: "2026-12-10T09:00:00Z",
      reasons: { "game.attraversamento.view_time_ms": { code: "no_pulse" } },
    });
    const { container } = chart([point(2)], [missing("x"), missing("y")]);
    expect(
      container.querySelectorAll('path[stroke="var(--ink-3)"]')
    ).toHaveLength(2);
    expect(container.textContent).toContain(t.reason.no_pulse);
  });

  test("the direction is of the scale, never of the person", () => {
    const { container } = chart([point(2), point(4)]);
    expect(container.textContent).toContain(t.direction.lower_is_faster);
    expect(container.textContent).not.toMatch(/better|worse|improv/i);
  });

  test("sessions that fell short by different amounts share one line", () => {
    expect(
      missingLines([
        { code: "too_little_signal", good_s: 3, needed_s: 30 },
        { code: "too_little_signal", good_s: 9, needed_s: 30 },
        "no_peak",
      ])
    ).toEqual([
      { n: 2, reason: "too_little_signal" },
      { n: 1, reason: "no_peak" },
    ]);
  });
});

describe("every game the person played", () => {
  const session = (n: number, more: object = {}) => ({
    id: `s${n}`,
    title: "Program session",
    status: "done",
    started_at: `2026-12-${String(10 + n).padStart(2, "0")}T09:00:00Z`,
    minutes: 3,
    assignment_id: null,
    recording_id: null,
    verdict: null,
    notes: 0,
    opened: false,
    capture: "none",
    order: n,
    measures: { "game.cucina.objects_held": 4 + n / 10 },
    reasons: {},
    ...more,
  });
  const round = (n: number, more: object = {}) => ({
    id: `own-${n}`,
    exercise: "cucina",
    at: `2026-12-${String(10 + n).padStart(2, "0")}T16:30:00Z`,
    level: 2,
    stars: 3,
    right: 8,
    total: 10,
    key: "game.cucina.objects_held",
    value: 4.1,
    ...more,
  });
  const timeline = (more: object = {}) => ({
    subject_id: "p1",
    since: "2026-11-01T00:00:00Z",
    until: "2026-12-24T00:00:00Z",
    weeks: 8,
    share_results: "nothing",
    sessions: [session(1), session(2)],
    assignments: [],
    adherence: null,
    measures: [
      {
        key: "game.cucina.objects_held",
        family: "cucina",
        metric: "objects_held",
        unit: null,
        direction: "higher_is_more",
        points: [],
      },
    ],
    changes: [],
    rounds: [],
    games: [],
    ...more,
  });

  test("the overview says, game by game, the level now, when last played, and how many rounds and how", async () => {
    answers({
      config: on("therapy"),
      "subjects/p1/timeline": timeline({
        games: [
          {
            exercise: "cucina",
            level: 5,
            last_played_at: "2026-12-23T16:00:00Z",
            in_sessions: 5,
            alone: 6,
          },
          {
            exercise: "pranzo",
            level: null,
            last_played_at: null,
            in_sessions: 1,
            alone: 0,
          },
        ],
      }),
    });
    show(<PatientOverview subject={subject()} weeks={8} />);
    const table = (await screen.findByRole("heading", { name: t.played.title }))
      .closest("section")!
      .querySelector("table")!;
    expect(
      [...table.querySelectorAll("th")].map((th) => th.textContent)
    ).toEqual(Object.values(t.played.head));
    const rows = [...table.querySelectorAll("tbody tr")].map((tr) =>
      [...tr.querySelectorAll("td")].map((td) => td.textContent)
    );
    expect(rows).toEqual([
      [
        messages.therapy.families.cucina,
        "5",
        "Dec 23, 2026",
        "5 rounds",
        "6 rounds",
      ],
      [
        messages.therapy.families.pranzo,
        "–",
        t.played.notYet,
        "1 round",
        "none",
      ],
    ]);
    // the rounds played alone are listed one by one, a tab away
    expect(
      screen.getByRole("link", { name: t.played.seeAlone }).getAttribute("href")
    ).toBe("?tab=sessions#alone");
  });

  test("a timeline of an older backend, without the games, draws no such table", async () => {
    const old: Record<string, unknown> = timeline();
    delete old.games;
    delete old.rounds;
    answers({ config: on("therapy"), "subjects/p1/timeline": old });
    show(<PatientOverview subject={subject()} weeks={8} />);
    expect(
      await screen.findByRole("heading", { name: t.games.title })
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: t.played.title })).toBeNull();
  });

  test("a session stopped before its end keeps the games finished in it", async () => {
    answers({
      "subjects/p1/timeline": timeline({
        sessions: [
          session(1),
          session(2, {
            status: "aborted",
            order: null,
            minutes: 0,
            measures: { "game.cucina.objects_held": 4.4 },
          }),
          session(3, { status: "aborted", order: null, measures: {} }),
        ],
      }),
    });
    show(<PatientSessions subjectId="p1" weeks={8} />);
    const rows = (await screen.findAllByRole("row")).map((r) => r.textContent);
    // newest first: stopped with nothing finished, stopped with one game, a whole one
    expect(rows[1]).toContain(t.sessions.stopped);
    expect(rows[1]).not.toContain("finished");
    expect(rows[1]).toContain("none");
    expect(rows[2]).toContain(`${t.sessions.stopped} · 1 game finished`);
    expect(rows[2]).toContain("1 value");
    // and its value is behind it, like any other session's
    fireEvent.click(screen.getAllByRole("button", { name: "1 value" })[0]);
    expect(await screen.findByText("4.4")).toBeTruthy();
  });

  test("the games played on their own have a place: newest first, with what the game showed", async () => {
    answers({
      "subjects/p1/timeline": timeline({
        sessions: [],
        rounds: [
          round(1),
          round(3, { stars: 2, right: null, total: null }),
          round(2, { exercise: "pranzo", key: null, value: null }),
        ],
      }),
    });
    show(<PatientSessions subjectId="p1" weeks={8} />);
    const section = (
      await screen.findByRole("heading", { name: t.alone.title })
    ).closest("section")!;
    expect(section.id).toBe("alone");
    expect(
      [...section.querySelectorAll("th")].map((th) => th.textContent)
    ).toEqual(Object.values(t.alone.head));
    const rows = [...section.querySelectorAll("tbody tr")].map((tr) =>
      [...tr.querySelectorAll("td")].map((td) => td.textContent)
    );
    // with its time, in the reader's own zone
    expect(rows.map((r) => r[0].replace(/\d\d:30 [AP]M$/, "h:30"))).toEqual([
      "Dec 13, 2026, h:30",
      "Dec 12, 2026, h:30",
      "Dec 11, 2026, h:30",
    ]);
    expect(rows[0].slice(1, 5)).toEqual([
      messages.therapy.families.cucina,
      "2",
      "2",
      "–",
    ]);
    // a round whose host sent no value says so, and keeps its date, level and stars
    expect(rows[1].slice(1)).toEqual([
      messages.therapy.families.pranzo,
      "2",
      "3",
      "8 of 10",
      t.alone.noValue,
    ]);
    expect(rows[2][5]).toContain("4.1");
    expect(rows[2][5]).toContain(t.measure.objects_held);
    // no session in the period is still said, above them
    expect(screen.getByText(t.sessions.none)).toBeTruthy();
  });

  test("nobody played on their own: said, not left out", async () => {
    answers({ "subjects/p1/timeline": timeline() });
    show(<PatientSessions subjectId="p1" weeks={8} />);
    expect(await screen.findByText(t.alone.none)).toBeTruthy();
  });
});

describe("the path", () => {
  const path = (canEdit = true) => (
    <PatientProgram subjectId="p1" name="Maria Rossi" canEdit={canEdit} />
  );

  test("somebody without a path is put on one from today", async () => {
    answers({ "subjects/p1/program": null, programs: catalogue });
    show(path());
    fireEvent.click(
      await screen.findByRole("button", { name: t.program.enrol })
    );
    const sheet = await screen.findByRole("dialog");
    await within(sheet).findByRole("option", { name: "The calm path" });
    fireEvent.change(within(sheet).getByLabelText(t.program.perWeek), {
      target: { value: "2" },
    });
    fireEvent.click(
      within(sheet).getByRole("button", { name: t.program.start })
    );
    await waitFor(() => expect(send).toHaveBeenCalled());
    const [method, url, body] = send.mock.calls[0];
    expect([method, url]).toEqual(["put", "subjects/p1/program"]);
    expect(body).toMatchObject({
      program: "calm-path",
      targets: { sessions_per_week: 2 },
    });
    expect(body.starts_on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test("a cleared target goes back to the path, a level left empty follows the person", async () => {
    answers({
      "subjects/p1/program": {
        ...program,
        targets: { sessions_per_week: 5, levels: { cucina: 3 } },
      },
      programs: catalogue,
      "exercises/cucina": { manifest: { difficulty: { min: 1, max: 5 } } },
    });
    show(path());
    fireEvent.click(
      await screen.findByRole("button", { name: t.program.targets })
    );
    const sheet = await screen.findByRole("dialog");
    // the ranges come from the games; one that cannot be asked keeps its field
    expect(await within(sheet).findByText(/from 1 to 5/)).toBeTruthy();
    fireEvent.change(within(sheet).getByLabelText(t.program.perWeek), {
      target: { value: "" },
    });
    fireEvent.change(within(sheet).getByDisplayValue("3"), {
      target: { value: "" },
    });
    fireEvent.click(
      within(sheet).getByRole("button", { name: t.program.save })
    );
    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        "patch",
        "subjects/p1/program/targets",
        {
          sessions_per_week: null,
          levels: {},
        }
      )
    );
  });

  test("ending it asks first, with the person's name", async () => {
    answers({ "subjects/p1/program": program });
    show(path());
    fireEvent.click(await screen.findByRole("button", { name: t.program.end }));
    expect((await screen.findByRole("dialog")).textContent).toContain(
      "Maria Rossi"
    );
    expect(send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: t.program.endConfirm }));
    await waitFor(() =>
      expect(send).toHaveBeenCalledWith("delete", "subjects/p1/program")
    );
  });

  test("the weeks are said in words, and a closed file has no buttons", async () => {
    answers({ "subjects/p1/program": program });
    show(path(false));
    expect(await screen.findByLabelText("week 2: 1 of 3")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("rest and games together", () => {
  const pair = (more: Partial<Association> = {}): Association =>
    ({
      pair: ["rest_closed.rel_alpha", "game.attraversamento.view_time_ms"],
      game: "attraversamento",
      level: 2,
      series: 1,
      unit: "share 0-1",
      direction: "lower_is_faster",
      state: "shown",
      standing: "unmeasured",
      n: 24,
      rho: 0.81,
      interval: [0.58, 0.89],
      p_adjusted: 0.0004,
      pairs_declared: 2,
      reason: null,
      points: [
        [0.3, 480, 1],
        [0.5, 300, 2],
      ],
      excluded: [],
      ...more,
    }) as Association;
  const given = (...pairs: Association[]) => {
    answers({
      "subjects/p1/associations": {
        indicative_from: 12,
        shown_from: 20,
        pairs,
      },
    });
    show(<Associations subjectId="p1" />);
  };

  test("a coefficient stands with its interval, its n and how many pairs were declared", async () => {
    given(pair());
    expect(await screen.findByText("Coefficient (rho): 0.81")).toBeTruthy();
    expect(screen.getByText("95 % interval: 0.58 to 0.89")).toBeTruthy();
    expect(
      screen.getByText("p ≤ 0.001, corrected for 2 declared pairs")
    ).toBeTruthy();
    expect(screen.getByText("Sessions with both values: 24")).toBeTruthy();
    expect(screen.getByText(t.assoc.how)).toBeTruthy();
    expect(screen.getByText(t.assoc.unmeasured)).toBeTruthy();
    expect(screen.queryByText(/^Indicative/)).toBeNull();
  });

  // rho is of the turned scale, so where lower is faster a positive one means that more
  // of the reading goes with a shorter time (backend `patient_report/pdf.py`)
  test.each([
    ["lower_is_faster", 0.81, "lower"],
    ["lower_is_faster", -0.81, "higher"],
    ["higher_is_more", 0.81, "higher"],
    ["higher_is_more", -0.81, "lower"],
  ] as const)(
    "%s with rho %d: a higher reading, a %s threshold",
    async (direction, rho, way) => {
      given(pair({ direction, rho }));
      expect(await screen.findByText(t.assoc.together[way])).toBeTruthy();
    }
  );

  test("an interval over zero says that these sessions do not tell", async () => {
    given(pair({ rho: 0.1, interval: [-0.3, 0.5] }));
    expect(await screen.findByText(t.assoc.wide)).toBeTruthy();
    expect(screen.queryByText(t.assoc.together.lower)).toBeNull();
  });

  test("before twelve sessions there are points and no number", async () => {
    given(pair({ state: "points", n: 9, rho: null, interval: null }));
    expect(await screen.findByText(/3 still to come/)).toBeTruthy();
    expect(screen.queryByText(/rho/)).toBeNull();
    expect(screen.getByRole("img").querySelectorAll("circle")).toHaveLength(2);
  });

  test("from twelve to twenty it is indicative, and says so", async () => {
    given(pair({ state: "indicative", n: 14 }));
    expect(
      await screen.findByText("Indicative: from 20 sessions on this mark goes.")
    ).toBeTruthy();
  });

  test("a loose measure loses its number, one kept for ourselves is not there", async () => {
    given(
      pair({ standing: "csv" }),
      pair({
        standing: "internal",
        pair: [
          "rest_open.ratio_theta_beta",
          "game.attraversamento.view_time_ms",
        ],
      })
    );
    expect(await screen.findByText(t.assoc.loose)).toBeTruthy();
    expect(screen.queryByText(/rho/)).toBeNull();
    expect(screen.getAllByRole("img")).toHaveLength(1);
  });

  test("what was left out is listed with its reason in words", async () => {
    given(
      pair({
        excluded: [
          { session: 9, reason: "too_little_signal" },
          { session: 4, reason: "too_little_signal" },
        ] as never,
      })
    );
    expect(
      await screen.findByText(
        `sessions 4, 9: ${t.reason.too_little_signal_short}`
      )
    ).toBeTruthy();
  });
});

describe("the reports", () => {
  const report = (more: Partial<Report> = {}): Report =>
    ({
      id: "r1",
      number: 1,
      kind: "period",
      state: "ready",
      locale: "it",
      session_id: null,
      since: "2026-10-01T00:00:00Z",
      until: "2026-12-01T00:00:00Z",
      created_at: "2026-12-02T09:00:00Z",
      supersedes: null,
      withdrawn_at: null,
      withdrawn_reason: null,
      files: [
        { name: "signal/2-raw.csv.gz", size: 5_000_000 },
        { name: "sessions.csv", size: 2_000 },
        { name: "report.pdf", size: 100_000 },
      ],
      ...more,
    }) as Report;
  const timeline = {
    sessions: [
      {
        id: "s1",
        order: 1,
        capture: "upload",
        status: "done",
        started_at: "2026-12-01T09:00:00Z",
      },
      {
        id: "s2",
        order: 2,
        capture: "none",
        status: "done",
        started_at: "2026-12-02T09:00:00Z",
      },
    ],
  };

  test("a link is asked for on the click: it lasts five minutes", async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    answers({
      "subjects/p1/reports": [report()],
      "subjects/p1/reports/r1/files/report.pdf": { url: "https://s3/x" },
    });
    show(<Reports subject={subject()} />);
    const pdf = await screen.findByRole("button", { name: t.report.pdf });
    expect(get).toHaveBeenCalledTimes(1);
    await act(async () => fireEvent.click(pdf));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(get).toHaveBeenLastCalledWith(
      "subjects/p1/reports/r1/files/report.pdf"
    );
    click.mockRestore();
  });

  test("while one is being written the list is asked again, then no more", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let state = "queued";
    answers({
      "subjects/p1/reports": () => [report({ state, files: [] } as never)],
    });
    show(<Reports subject={subject()} />);
    expect(await screen.findByText(t.report.state.queued)).toBeTruthy();
    state = "ready";
    await act(() => vi.advanceTimersByTimeAsync(15_100));
    expect(await screen.findByText(t.report.state.ready)).toBeTruthy();
    const asked = get.mock.calls.length;
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(get.mock.calls.length).toBe(asked);
  });

  test("a new one on one session offers only those with the headband", async () => {
    answers({
      "subjects/p1/reports": [],
      "subjects/p1/timeline": timeline,
    });
    show(<Reports subject={subject()} />);
    expect(await screen.findByText(t.report.none)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.report.new }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.click(sheet.getByRole("radio", { name: t.report.aboutSession }));
    const which = await sheet.findByLabelText(t.report.which);
    await waitFor(() =>
      expect(within(which).getAllByRole("option")).toHaveLength(1)
    );
    fireEvent.click(sheet.getByRole("button", { name: t.report.create }));
    await waitFor(() =>
      expect(send).toHaveBeenCalledWith("post", "subjects/p1/reports", {
        kind: "session",
        locale: "en",
        session_id: "s1",
        supersedes: undefined,
      })
    );
  });

  test("a correction names the one it takes the place of", async () => {
    answers({
      "subjects/p1/reports": [report()],
      "subjects/p1/timeline": timeline,
    });
    show(<Reports subject={subject()} />);
    fireEvent.click(
      await screen.findByRole("button", { name: t.report.correct })
    );
    fireEvent.click(screen.getByRole("button", { name: t.report.create }));
    await waitFor(() => expect(send).toHaveBeenCalled());
    expect(send.mock.calls[0][2]).toMatchObject({
      supersedes: "r1",
      kind: "period",
      locale: "it",
    });
  });

  test("a withdrawal gives a reason, and the line stays with it", async () => {
    answers({
      "subjects/p1/reports": [
        report({ id: "r2", number: 2 }),
        report({
          state: "withdrawn",
          files: [],
          withdrawn_at: "2026-12-03T09:00:00Z",
          withdrawn_reason: "wrong_patient",
        }),
      ],
    });
    show(<Reports subject={subject()} />);
    expect(
      await screen.findByText(new RegExp(t.report.reasons.wrong_patient))
    ).toBeTruthy();
    // the withdrawn one cannot be withdrawn again, nor corrected
    const buttons = screen.getAllByRole("button", { name: t.report.withdraw });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.change(sheet.getByLabelText(t.report.why), {
      target: { value: "patient_asked" },
    });
    fireEvent.click(sheet.getByRole("button", { name: t.report.withdraw }));
    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        "post",
        "subjects/p1/reports/r2/withdraw",
        { reason: "patient_asked" }
      )
    );
  });

  test("the reasons it cannot be asked for are said before anybody tries", async () => {
    answers({ "subjects/p1/reports": [] });
    show(<Reports subject={subject({ accepted_at: null })} />);
    expect(await screen.findByText(t.report.barred.accept)).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.report.new })).toBeNull();
    cleanup();
    show(
      <Reports
        subject={subject({ headband_stopped_at: "2026-12-01T09:00:00Z" })}
      />
    );
    expect(await screen.findByText(/stopped the headband on/)).toBeTruthy();
  });

  test.each(["acceptance_required", "headband_stopped", "bad_report"] as const)(
    "the refusal %s is put in words",
    async (code) => {
      answers({
        "subjects/p1/reports": [],
        "subjects/p1/timeline": timeline,
      });
      send.mockRejectedValue(
        new ApiRequestError(409, { code, message: "raw server words" })
      );
      show(<Reports subject={subject()} />);
      fireEvent.click(
        await screen.findByRole("button", { name: t.report.new })
      );
      fireEvent.click(screen.getByRole("button", { name: t.report.create }));
      expect(await screen.findByText(messages.errors[code])).toBeTruthy();
      expect(screen.queryByText(/raw server words/)).toBeNull();
    }
  );
});

describe("the patient's page", () => {
  const page = (more: Record<string, unknown> = {}) =>
    show(<PatientPage subject={subject(more)} workspace={undefined} />);
  const tabs = async () =>
    within(await screen.findByRole("navigation", { name: t.patient.tabs }))
      .getAllByRole("link")
      .map((a) => a.textContent);

  test("the parts follow what is on: what is off is absent", async () => {
    answers({ config: on("therapy") });
    page();
    await waitFor(async () =>
      expect(await tabs()).toEqual([
        t.patient.tab.overview,
        t.patient.tab.sessions,
        t.patient.tab.map,
        t.patient.tab.file,
      ])
    );
  });

  test("everything on, and the message that waits marks its tab", async () => {
    answers({ config: on("therapy", "programs", "statistical_report") });
    page({ waiting_since: "2026-12-20T08:00:00Z" });
    await waitFor(async () => expect(await tabs()).toHaveLength(7));
    expect((await tabs())[5]).toContain(t.patient.waits);
    expect(
      screen
        .getByRole("link", { name: t.attention.answer })
        .getAttribute("href")
    ).toBe("?tab=messages");
  });

  test("a person the reader does not follow has a code and a care team, no tab", async () => {
    answers({ config: on("therapy", "programs"), "workspaces/w1/members": [] });
    page({ readable: false, display_name: null });
    expect(await screen.findByRole("heading", { name: "P-1" })).toBeTruthy();
    expect(screen.getByText(messages.subjects.page.rosterTitle)).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(get.mock.calls.flat()).not.toContain("subjects/p1/timeline?weeks=8");
  });

  test("a tab that is off opens the first one there is", async () => {
    search.mockReturnValue(new URLSearchParams("tab=reports"));
    answers({ config: on("therapy") });
    page();
    await waitFor(() =>
      expect(
        screen
          .getByRole("link", { name: t.patient.tab.overview })
          .getAttribute("aria-current")
      ).toBe("page")
    );
  });
});
