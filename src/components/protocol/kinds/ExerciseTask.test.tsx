import { act, cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import messages from "../../../../messages/en.json";
import "./index";
import { api } from "@/lib/api";
import type { ExerciseDetail } from "@/lib/exercises/host";
import { envelope } from "@/lib/exercises/protocol";
import type { MarkerDraft } from "@/lib/protocol/marker";
import { getTaskKind } from "@/lib/protocol/registry";
import type { TaskResult } from "@/lib/protocol/types";

const ORIGIN = "https://exercises.example";
const DETAIL: ExerciseDetail = {
  slug: "garden-gate",
  version: "1.0.0",
  state: "published",
  base_url: `${ORIGIN}/garden-gate/1.0.0/`,
  entry: "index.html",
  level: 3,
  manifest: {
    difficulty: { min: 1, max: 8 },
    trial_events: [{ type: "response" }],
    round: { min_s: 120, max_s: 240 },
  },
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function mount(
  detail: ExerciseDetail,
  config: Record<string, unknown> = {}
) {
  vi.spyOn(api, "get").mockResolvedValue(detail);
  const put = vi.spyOn(api, "put").mockResolvedValue({});
  const emitted: MarkerDraft[] = [];
  const results: TaskResult[] = [];
  const { Renderer, configSchema } = getTaskKind("exercise");
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Renderer
        config={
          configSchema.parse({
            exercise: "garden-gate@1.0.0",
            ...config,
          }) as never
        }
        stepId="s1"
        phase="s1"
        seed={1}
        emit={(draft) => emitted.push(draft)}
        onComplete={(r) => results.push(r)}
        reducedMotion={false}
      />
    </NextIntlClientProvider>
  );
  await act(async () => {});
  return { emitted, results, put };
}

function fromExercise(
  frame: HTMLIFrameElement,
  message: unknown,
  origin = ORIGIN
) {
  act(() => {
    window.dispatchEvent(
      new MessageEvent("message", {
        data: envelope(message),
        origin,
        source: frame.contentWindow,
      })
    );
  });
}

test("the exercise runs sandboxed, on its own origin, and its level is kept", async () => {
  const { emitted, results, put } = await mount(DETAIL);
  const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
  expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
  expect(frame.src).toBe(`${ORIGIN}/garden-gate/1.0.0/index.html`);
  const posted = vi.spyOn(frame.contentWindow!, "postMessage");

  fromExercise(frame, { type: "ready", sdk: 1 });
  expect(posted).toHaveBeenCalledWith(
    expect.objectContaining({
      message: expect.objectContaining({ type: "init", level: 3 }),
    }),
    ORIGIN
  );
  const now = performance.timeOrigin + performance.now();
  fromExercise(frame, {
    type: "event",
    event: { t_host_ms: now, type: "response", payload: { rt_ms: 410 } },
  });
  // the same message from anywhere else is ignored
  fromExercise(
    frame,
    { type: "event", event: { t_host_ms: now, type: "response", payload: {} } },
    "https://evil.example"
  );
  expect(emitted.map((d) => d.label)).toEqual(["response"]);

  fromExercise(frame, {
    type: "end",
    summary: { d_prime: 2.1 },
    next_level: 4,
  });
  expect(put).toHaveBeenCalledWith("me/exercise-levels/garden-gate", {
    level: 4,
  });
  expect(results[0].summary).toMatchObject({
    exercise: "garden-gate@1.0.0",
    d_prime: 2.1,
    level: 4,
    events: 1,
  });
});

test("a fixed level is not stored for the person", async () => {
  const { put } = await mount(DETAIL, { level: 6 });
  const frame = screen.getByTitle("Exercise") as HTMLIFrameElement;
  const posted = vi.spyOn(frame.contentWindow!, "postMessage");
  fromExercise(frame, { type: "ready", sdk: 1 });
  expect(posted.mock.calls[0][0]).toMatchObject({ message: { level: 6 } });
  fromExercise(frame, { type: "end", summary: {}, next_level: 7 });
  expect(put).not.toHaveBeenCalled();
});

test("without a public origin the block says so and lets the person go on", async () => {
  const { results } = await mount({ ...DETAIL, base_url: null });
  expect(
    screen.getByText("This exercise cannot be opened here yet.")
  ).toBeTruthy();
  act(() => screen.getByRole("button", { name: "Continue" }).click());
  expect(results[0].summary).toMatchObject({ unavailable: "unavailable" });
});
