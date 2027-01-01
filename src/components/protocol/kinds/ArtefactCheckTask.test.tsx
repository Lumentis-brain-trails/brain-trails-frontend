import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import en from "../../../../messages/en.json";
import { ProtocolRunner } from "@/components/protocol/ProtocolRunner";
import "@/components/protocol/kinds";
import { eegAnchor } from "@/lib/protocol/clock";
import type { Marker } from "@/lib/protocol/marker";
import { parseProtocol } from "@/lib/protocol/schema";
import type { MarkerSink } from "@/lib/protocol/sink";
import type { TaskResult } from "@/lib/protocol/types";

function memorySink(): MarkerSink & { items: Marker[] } {
  const items: Marker[] = [];
  return {
    items,
    pending: 0,
    push: (m) => items.push(m),
    all: () => items,
    unacknowledged: () => items,
    flush: async () => {},
    flushBeacon: () => {},
  };
}

describe("ArtefactCheckTask in ProtocolRunner", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-19T05:00:00.000Z"));
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  test("stamps 1-minute start/stop markers and stamps countdown actions strictly at countdown end", () => {
    const sink = memorySink();
    const results: TaskResult[] = [];
    const t0 = performance.now();
    // 256 Hz ideal EEG clock anchored 500 ms before runner mount
    const anchor = eegAnchor(
      t0,
      () => ({ hostMsAtIndex0: t0 - 500, msPerSample: 1000 / 256 }),
      0,
      256
    );
    const protocol = parseProtocol({
      id: "cal",
      version: 1,
      title: "Artefact calibration",
      steps: [
        {
          id: "board",
          kind: "artefact-check",
          label: "Artefact check",
          config: { countdown_s: 3, eye_span_s: 60, end_tone: true },
        },
      ],
    });

    render(
      <NextIntlClientProvider locale="en" messages={en}>
        <ProtocolRunner
          protocol={protocol}
          seed={1}
          sink={sink}
          anchor={anchor}
          onFinish={(r) => results.push(...r)}
          onExit={() => {}}
        />
      </NextIntlClientProvider>
    );

    // 1. Trigger a countdown action ("Blink"): must NOT stamp `artefact_mark` until 3.000 s elapses!
    fireEvent.click(screen.getByRole("button", { name: /Blink/i }));
    expect(sink.items.filter((m) => m.label === "artefact_mark")).toHaveLength(
      0
    );

    act(() => {
      vi.advanceTimersByTime(2900);
    });
    expect(sink.items.filter((m) => m.label === "artefact_mark")).toHaveLength(
      0
    );

    act(() => {
      vi.advanceTimersByTime(100);
    });
    const blinkMarks = sink.items.filter((m) => m.label === "artefact_mark");
    expect(blinkMarks).toHaveLength(1);
    expect(blinkMarks[0].meta.action).toBe("blink");
    // 500 ms EEG lead-in + 3000 ms countdown = 3500 ms on the EEG session clock
    expect((blinkMarks[0].tSessionS ?? 0) * 1000).toBeCloseTo(3500, 0);
    expect(screen.getByText(/NOW — Blink!/i)).toBeInTheDocument();

    // Clear the 1.1 s "NOW!" hold banner
    act(() => {
      vi.advanceTimersByTime(1200);
    });

    // 2. Trigger all remaining countdown actions via keyboard shortcut ("5" -> jaw_clench)
    fireEvent.keyDown(window, { key: "5" });
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    const marksAfterJaw = sink.items.filter((m) => m.label === "artefact_mark");
    expect(marksAfterJaw).toHaveLength(2);
    expect(marksAfterJaw[1].meta.action).toBe("jaw_clench");

    act(() => {
      vi.advanceTimersByTime(1200);
    });

    // 3. Trigger "Eyes closed" (1 minute = 60,000 ms): stamps start immediately and stop at 60 s
    fireEvent.click(screen.getByRole("button", { name: /Eyes closed/i }));
    const starts = sink.items.filter((m) => m.label === "artefact_span_start");
    expect(starts).toHaveLength(1);
    expect(starts[0].meta.action).toBe("eyes_closed");
    expect(
      sink.items.filter((m) => m.label === "artefact_span_end")
    ).toHaveLength(0);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    const stops = sink.items.filter((m) => m.label === "artefact_span_end");
    expect(stops).toHaveLength(1);
    expect(stops[0].meta).toMatchObject({
      action: "eyes_closed",
      span_id: 1,
      duration_ms: 60000,
      early: false,
    });
    expect(
      ((stops[0].tSessionS ?? 0) - (starts[0].tSessionS ?? 0)) * 1000
    ).toBeCloseTo(60_000, 0);

    // 4. Download CSV and finish session
    const createUrl = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:csv");
    const revokeUrl = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    fireEvent.click(screen.getByRole("button", { name: /Download CSV/i }));
    expect(createUrl).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);

    createUrl.mockRestore();
    revokeUrl.mockRestore();
    clickSpy.mockRestore();

    fireEvent.click(
      screen.getByRole("button", { name: /Finish calibration/i })
    );
    return vi.runAllTimersAsync().then(() => {
      expect(results).toHaveLength(1);
      expect(results[0].summary.count).toBe(4);
    });
  });

  test("renders live 4-channel EEG monitor and shows live preprocessing handling when signal streams", () => {
    const sink = memorySink();
    const listeners = new Set<
      (packet: {
        channel: "TP9" | "AF7" | "AF8" | "TP10";
        sampleIndex: number;
        samples: number[];
        hostMs: number;
      }) => void
    >();
    const signal = {
      subscribe(fn: (p: never) => void) {
        listeners.add(fn as never);
        return () => listeners.delete(fn as never);
      },
    };
    const protocol = parseProtocol({
      id: "cal-live",
      version: 1,
      title: "Artefact calibration",
      steps: [
        {
          id: "board",
          kind: "artefact-check",
          label: "Artefact check",
          config: { countdown_s: 2, eye_span_s: 10, end_tone: false },
        },
      ],
    });

    render(
      <NextIntlClientProvider locale="en" messages={en}>
        <ProtocolRunner
          protocol={protocol}
          seed={1}
          sink={sink}
          signal={signal}
          onFinish={() => {}}
          onExit={() => {}}
        />
      </NextIntlClientProvider>
    );

    expect(
      screen.getByText(/Live EEG & preprocessing inspector/i)
    ).toBeInTheDocument();
    // Simulate a 1-second jaw EMG burst on TP9/TP10 (34 Hz, 24 uV peak)
    const quiet = Array.from(
      { length: 256 },
      (_, i) => 8 * Math.sin((2 * Math.PI * 10 * i) / 256)
    );
    const jaw = Array.from(
      { length: 256 },
      (_, i) => quiet[i] + 24 * Math.sin((2 * Math.PI * 34 * i) / 256)
    );
    act(() => {
      const now = performance.now();
      const channels = [
        ["TP9", jaw],
        ["AF7", quiet],
        ["AF8", quiet],
        ["TP10", jaw],
      ] as const;
      for (const fn of listeners) {
        for (const [channel, samples] of channels) {
          fn({
            channel,
            sampleIndex: 0,
            samples,
            hostMs: now,
          });
        }
      }
      vi.advanceTimersByTime(250);
    });
    expect(screen.getByText(/Jaw EMG \(TP9\/TP10\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Raw EEG$/i }));
  });
});
