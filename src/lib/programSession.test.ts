import { afterEach, expect, test, vi } from "vitest";
import { ApiRequestError } from "@/lib/api";
import {
  UnplayableSessionError,
  playedSomething,
  sessionPlan,
  sessionSummary,
  startRefusal,
  startTodaySession,
  stepNames,
} from "./programSession";
import type { ProgramSlot } from "./programs";
import type { ProtocolDefinition } from "./protocol/types";

const PLAN = {
  id: "cc0bc353",
  version: 1,
  title: "Program session",
  startMarker: "session_start",
  endMarker: "session_end",
  steps: [
    {
      id: "1-garden-gate",
      kind: "exercise",
      label: "The garden gate",
      phase: "1-garden-gate",
      config: { exercise: "garden-gate@0.2.0", round_s: 120, level: 2 },
      block: {
        block_id: "1-garden-gate",
        node_path: "root/1-garden-gate",
        iteration: null,
        condition: "warm_up",
      },
    },
    {
      id: "2-post-office",
      kind: "exercise",
      label: "The post office",
      phase: "2-post-office",
      config: { exercise: "post-office@0.2.0", round_s: 420, level: 4 },
      block: {
        block_id: "2-post-office",
        node_path: "root/2-post-office",
        iteration: null,
        condition: "core",
      },
    },
  ],
};

const slot = (over: Partial<ProgramSlot>): ProgramSlot => ({
  exercise: "garden-gate",
  role: "core",
  minutes: 2,
  available: true,
  version: "0.2.0",
  title: null,
  level: 2,
  level_source: "staircase",
  ...over,
});

afterEach(() => vi.unstubAllGlobals());

test("the start is one POST, which says whether the headband is worn", async () => {
  const fetchMock = vi.fn(async () => Response.json({ id: "s1" }));
  vi.stubGlobal("fetch", fetchMock);
  await expect(startTodaySession()).resolves.toEqual({ id: "s1" });
  expect(fetchMock).toHaveBeenLastCalledWith(
    "/api/backend/me/program/today/start",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ headband: false }),
    })
  );
  await startTodaySession(true);
  expect(fetchMock).toHaveBeenLastCalledWith(
    "/api/backend/me/program/today/start",
    expect.objectContaining({ body: JSON.stringify({ headband: true }) })
  );
});

test("each refusal of the start is told apart; the rest is worth another try", () => {
  const refused = (status: number, code: string) =>
    startRefusal(new ApiRequestError(status, { code, message: code }));
  expect(refused(403, "tier_required")).toBe("tier");
  expect(refused(409, "no_session_today")).toBe("no_session");
  expect(refused(409, "nothing_to_play")).toBe("not_ready");
  expect(refused(404, "no_program")).toBe("waiting");
  expect(refused(409, "consent_not_attested")).toBe("waiting");
  expect(refused(409, "busy")).toBe("failed");
  expect(refused(500, "unknown")).toBe("failed");
  expect(startRefusal(new TypeError("Failed to fetch"))).toBe("failed");
  // a session opened that this app cannot play: a retry would open another like it
  expect(startRefusal(new UnplayableSessionError())).toBe("unplayable");
});

test("the plan is run as given: the same object, once checked", () => {
  const plan = sessionPlan({ capture: "none", resolved_plan: PLAN });
  expect(plan).toBe(PLAN);
});

test("a session this runner cannot play has no plan here", () => {
  const withSteps = (steps: unknown) =>
    sessionPlan({ capture: "none", resolved_plan: { ...PLAN, steps } });
  expect(sessionPlan({ capture: "none", resolved_plan: null })).toBeNull();
  // a live session is the run page's, and rests are only for a headband that records
  expect(sessionPlan({ capture: "stream", resolved_plan: PLAN })).toBeNull();
  const rest = { ...PLAN.steps[0], id: "r", kind: "baseline" };
  const rested = { ...rest, config: { duration_s: 60, eyes: "open" } };
  expect(withSteps([rested, PLAN.steps[0]])).toBeNull();
  const banded = (steps: unknown[]) =>
    sessionPlan({ capture: "upload", resolved_plan: { ...PLAN, steps } });
  expect(banded([rested, PLAN.steps[0]])?.steps).toHaveLength(2);
  // rests alone are no session
  expect(banded([rested])).toBeNull();
  expect(withSteps([])).toBeNull();
  expect(withSteps("none")).toBeNull();
  expect(withSteps([null])).toBeNull();
  expect(withSteps([{ ...PLAN.steps[0], kind: "video" }])).toBeNull();
  expect(withSteps([{ ...PLAN.steps[0], id: "" }])).toBeNull();
  expect(withSteps([{ ...PLAN.steps[0], config: null }])).toBeNull();
  expect(
    withSteps([{ ...PLAN.steps[0], config: { exercise: "garden-gate" } }])
  ).toBeNull();
  // the block reads the round as given: a plan without one is not filled in here
  expect(
    withSteps([{ ...PLAN.steps[0], config: { exercise: "garden-gate@0.2.0" } }])
  ).toBeNull();
  expect(
    sessionPlan({ capture: "none", resolved_plan: { ...PLAN, id: 7 } })
  ).toBeNull();
  expect(
    sessionPlan({ capture: "none", resolved_plan: { ...PLAN, version: "1" } })
  ).toBeNull();
});

test("steps are named in the reader's language from the day's slots", () => {
  const plan = PLAN as unknown as ProtocolDefinition;
  const slots = [
    slot({
      title: { en: "The garden gate", it: "Il cancello del giardino" },
    }),
    // not published under this name: never the title of a step
    slot({ exercise: "post-office", available: false, title: { it: "No" } }),
  ];
  expect(stepNames(plan, slots, "it-CH")).toEqual([
    "Il cancello del giardino",
    "The post office",
  ]);
  expect(stepNames(plan, slots, "en")).toEqual([
    "The garden gate",
    "The post office",
  ]);
  // without a label either, the exercise's own name
  const bare = {
    ...plan,
    steps: [{ ...plan.steps[1], label: "" }],
  };
  expect(stepNames(bare, [], "en")).toEqual(["post-office"]);
});

test("the summary is each step's own by id; played means a round reached its end", () => {
  const results = [
    {
      stepId: "1-garden-gate",
      taskKind: "exercise",
      summary: { exercise: "garden-gate@0.2.0", d_prime: 2.1, level: 3 },
    },
    {
      stepId: "2-post-office",
      taskKind: "exercise",
      summary: { exercise: "post-office@0.2.0", left: true },
    },
  ];
  expect(sessionSummary(results)).toEqual({
    "1-garden-gate": { exercise: "garden-gate@0.2.0", d_prime: 2.1, level: 3 },
    "2-post-office": { exercise: "post-office@0.2.0", left: true },
  });
  expect(playedSomething(results)).toBe(true);
  expect(playedSomething(results.slice(1))).toBe(false);
  expect(playedSomething([])).toBe(false);
});
