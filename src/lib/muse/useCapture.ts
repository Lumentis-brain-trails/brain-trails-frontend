"use client";

/**
 * Recording a run with a headband: start, the clock its markers go on, stop. The same
 * for a protocol's run (`RunProtocol`) and for today's session at home (`useHeadband`,
 * plan V6, sprint 6), which differ in everything around it: what the screen says, and
 * what a headband that drops does to the run.
 */
import { useCallback } from "react";
import type { StoppedCapture } from "@/lib/muse/captureFiles";
import type { useMuse } from "@/lib/muse/useMuse";
import { type ClockAnchor, eegAnchor } from "@/lib/protocol/clock";

/** How long a start waits for the headband's first samples before giving up on them. */
export const SYNC_TIMEOUT_MS = 15_000;
/** How often the clock is asked for meanwhile. */
export const SYNC_POLL_MS = 100;

type Muse = Pick<
  ReturnType<typeof useMuse>,
  | "startRecording"
  | "stopRecording"
  | "readFirstSampleIndex"
  | "readTimelineFit"
  | "deviceName"
  | "model"
>;

export function useCapture(muse: Muse) {
  const {
    startRecording,
    stopRecording,
    readFirstSampleIndex,
    readTimelineFit,
    deviceName,
    model,
  } = muse;

  /**
   * The headband's clock, once the device's is fitted and the recording has its first
   * sample: every marker then lands on EEG time, never on a guess. Null until then.
   */
  const clock = useCallback((): ClockAnchor | null => {
    const first = readFirstSampleIndex();
    return first !== null && readTimelineFit() !== null
      ? eegAnchor(performance.now(), readTimelineFit, first)
      : null;
  }, [readFirstSampleIndex, readTimelineFit]);

  /** Start recording and wait for the clock. Null when no signal came in time. */
  const record = useCallback(async (): Promise<ClockAnchor | null> => {
    startRecording();
    const until = performance.now() + SYNC_TIMEOUT_MS;
    for (;;) {
      const anchor = clock();
      if (anchor || performance.now() > until) return anchor;
      await new Promise((resolve) => setTimeout(resolve, SYNC_POLL_MS));
    }
  }, [clock, startRecording]);

  /** Stop; null when not one sample was recorded: there is nothing to send. */
  const stop = useCallback((): StoppedCapture | null => {
    const stopped = stopRecording();
    return stopped && stopped.capture.sampleCount > 0
      ? { ...stopped, deviceName: deviceName ?? "Muse", model }
      : null;
  }, [deviceName, model, stopRecording]);

  return { start: startRecording, clock, record, stop };
}
