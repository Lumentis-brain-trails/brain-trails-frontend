import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import type { Headband } from "@/lib/headband";
import type { QualityLevel } from "@/lib/muse/quality";
import { BandMoment } from "./BandMoment";

vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: vi.fn(async () => ({})) },
}));
afterEach(cleanup);

const t = en.app.band;
const connect = vi.fn(async () => undefined);
function band(over: {
  status?: string;
  failed?: boolean;
  levels?: Record<string, QualityLevel>;
}): Headband {
  const quality = Object.fromEntries(
    ["TP9", "AF7", "AF8", "TP10"].map((c) => [
      c,
      { level: over.levels?.[c] ?? "good" },
    ])
  );
  const status = over.status ?? "connected";
  return {
    muse: {
      status,
      quality,
      allGood: Object.values(quality).every((q) => q.level === "good"),
      failure: over.failed ? { code: "noneSelected" } : null,
      connect,
    },
    connected: status === "connected",
    supported: true,
    simulator: null,
  } as unknown as Headband;
}
const onStart = vi.fn();
const onWithout = vi.fn();
const onBack = vi.fn();
const tree = (b: Headband) => (
  <NextIntlClientProvider locale="en" messages={en}>
    <QueryClientProvider client={new QueryClient()}>
      <BandMoment
        band={b}
        onStart={onStart}
        onWithout={onWithout}
        onBack={onBack}
      />
    </QueryClientProvider>
  </NextIntlClientProvider>
);
const button = (name: string) => screen.queryByRole("button", { name });

test("the way back is there while it connects, touches or cannot be reached", () => {
  const view = render(tree(band({ status: "idle" })));
  for (const state of [
    band({ status: "idle" }),
    band({ status: "connecting" }),
    band({}),
  ]) {
    onBack.mockClear();
    view.rerender(tree(state));
    fireEvent.click(button(en.glass.back)!);
    expect(onBack).toHaveBeenCalledOnce();
  }
});

test("one thing to do at a time, and every point named in words", () => {
  const view = render(tree(band({ levels: { TP10: "flat", AF8: "flat" } })));
  expect(screen.getByRole("status").textContent).toBe(t.fix.AF8);
  expect(
    screen.getByRole("img", {
      name: /left ear: touching.*right of the forehead: to adjust.*right ear: to adjust/,
    })
  ).toBeTruthy();
  // starting as it is stays possible
  expect(button(t.startAnyway)).toBeTruthy();
  view.rerender(tree(band({ levels: { TP10: "flat" } })));
  expect(screen.getByRole("status").textContent).toBe(t.fix.TP10);
  view.rerender(tree(band({ levels: { TP10: "noisy" } })));
  expect(screen.getByRole("status").textContent).toBe(t.still.ear);
  view.rerender(tree(band({ levels: { AF7: "unknown" } })));
  expect(screen.getByRole("status").textContent).toBe(t.listening);
  view.rerender(tree(band({})));
  expect(screen.getByRole("status").textContent).toBe(t.contactGood);
  fireEvent.click(button(t.start)!);
  expect(onStart).toHaveBeenCalledOnce();
});

test("after two tries that did not connect, today is played without it", () => {
  const view = render(tree(band({ status: "idle" })));
  fireEvent.click(button(t.connect)!);
  view.rerender(tree(band({ status: "idle", failed: true })));
  // the first failure says what happened and leaves the button where it was
  expect(screen.queryByText(t.enoughTitle)).toBeNull();
  fireEvent.click(button(t.connect)!);
  view.rerender(tree(band({ status: "connecting" })));
  expect(screen.queryByText(t.enoughTitle)).toBeNull();
  view.rerender(tree(band({ status: "idle", failed: true })));
  expect(screen.getByRole("heading", { name: t.enoughTitle })).toBeTruthy();
  expect(button(t.without)!.dataset.kind).toBe("main");
  fireEvent.click(button(t.again)!);
  expect(connect).toHaveBeenCalledTimes(3);
  fireEvent.click(button(t.without)!);
  expect(onWithout).toHaveBeenCalledOnce();
});
