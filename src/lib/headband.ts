"use client";

/**
 * The headband of a session at home (plan V6, sprint 4), for the screens that lead it:
 * the device, its contact, the clock the markers go on and the files at the end. What
 * the screens say about it is theirs (`components/moments/BandMoment.tsx`).
 */
import { useCallback, useState, useSyncExternalStore } from "react";
import { devToolsAllowed } from "@/lib/env";
import type { StoppedCapture } from "@/lib/muse/captureFiles";
import {
  BluetoothMuse,
  type MuseDevice,
  SimulatedMuse,
  bluetoothTransport,
} from "@/lib/muse/device";
import { useMuse } from "@/lib/muse/useMuse";
import { type ClockAnchor, eegAnchor } from "@/lib/protocol/clock";

// Never for testers: a simulated session looks real and is not (`lib/env.ts`).
const SIMULATOR_ALLOWED = devToolsAllowed(process.env.NEXT_PUBLIC_APP_ENV);

/** How long the start waits for the headband's first samples before going on without. */
const SYNC_TIMEOUT_MS = 15_000;

export function useHeadband() {
  const [simulated, setSimulated] = useState(SIMULATOR_ALLOWED);
  const createDevice = useCallback(
    (): MuseDevice =>
      simulated ? new SimulatedMuse({ model: "muse-2" }) : new BluetoothMuse(),
    [simulated]
  );
  const muse = useMuse(createDevice);
  const transport = useSyncExternalStore(
    () => () => {},
    () => bluetoothTransport() !== null,
    () => false
  );
  const { readFirstSampleIndex, readTimelineFit, startRecording } = muse;

  /**
   * Start recording and wait for the clock: the device's is fitted and the recording has
   * its first sample, so every marker lands on EEG time. Null when no signal came.
   */
  const record = useCallback(async (): Promise<ClockAnchor | null> => {
    startRecording();
    const until = performance.now() + SYNC_TIMEOUT_MS;
    for (;;) {
      const first = readFirstSampleIndex();
      if (first !== null && readTimelineFit() !== null)
        return eegAnchor(performance.now(), readTimelineFit, first);
      if (performance.now() > until) return null;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }, [readFirstSampleIndex, readTimelineFit, startRecording]);

  const { stopRecording, deviceName, model } = muse;
  /** Stop; null when not one sample was recorded: there is nothing to send. */
  const stop = useCallback((): StoppedCapture | null => {
    const stopped = stopRecording();
    return stopped && stopped.capture.sampleCount > 0
      ? { ...stopped, deviceName: deviceName ?? "Muse", model }
      : null;
  }, [deviceName, model, stopRecording]);

  return {
    muse,
    connected: muse.status === "connected",
    /** This browser can reach a headband (or, on our own builds, simulate one). */
    supported: simulated || transport,
    simulator: SIMULATOR_ALLOWED ? { on: simulated, set: setSimulated } : null,
    record,
    stop,
  };
}

export type Headband = ReturnType<typeof useHeadband>;
