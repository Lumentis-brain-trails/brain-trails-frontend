"use client";

/**
 * The headband of a session at home (plan V6, sprint 4), for the screens that lead it:
 * the device, its contact, the clock the markers go on and the files at the end. What
 * the screens say about it is theirs (`components/moments/BandMoment.tsx`).
 */
import { useCallback, useState, useSyncExternalStore } from "react";
import { devToolsAllowed } from "@/lib/env";
import {
  BluetoothMuse,
  type MuseDevice,
  SimulatedMuse,
  bluetoothTransport,
} from "@/lib/muse/device";
import { useCapture } from "@/lib/muse/useCapture";
import { useMuse } from "@/lib/muse/useMuse";

// Never for testers: a simulated session looks real and is not (`lib/env.ts`).
const SIMULATOR_ALLOWED = devToolsAllowed(process.env.NEXT_PUBLIC_APP_ENV);

/** Whether this browser, or the native shell, can reach a Bluetooth headband at all. */
function useBluetooth(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => bluetoothTransport() !== null,
    () => false
  );
}

/**
 * Whether a session with the headband can be offered on this device: elsewhere the
 * choice is absent and one line says why (gap L12).
 */
export function useHeadbandHere(): boolean {
  return useBluetooth() || SIMULATOR_ALLOWED;
}

export function useHeadband() {
  const [simulated, setSimulated] = useState(SIMULATOR_ALLOWED);
  const createDevice = useCallback(
    (): MuseDevice =>
      simulated ? new SimulatedMuse({ model: "muse-2" }) : new BluetoothMuse(),
    [simulated]
  );
  const muse = useMuse(createDevice);
  const transport = useBluetooth();
  const { record, stop } = useCapture(muse);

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
