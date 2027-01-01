/**
 * An invented headband for the gallery and the tests: two frontal electrodes whose theta
 * can be turned up and down while they stream. Never offered to anybody as a device: it
 * exists so the moment can be looked at without one.
 */
import type { EegPacket } from "@/lib/neurofeedback/engine";
import type { EegFeed } from "@/lib/protocol/types";
import { mulberry32 } from "@/lib/protocol/rng";

export interface SimulatedHeadband extends EegFeed {
  /** Theta at the forehead, in microvolts: 2 is as at rest, 12 is far from it. */
  setTheta(microvolts: number): void;
  /** Send the packets of `seconds` of signal, now. */
  push(seconds: number): void;
}

const SFREQ = 256;
const PACKET = 12;

export function simulatedHeadband(seed = 5): SimulatedHeadband {
  const rng = mulberry32(seed);
  const listeners = new Set<(packet: EegPacket) => void>();
  const phase = Array.from({ length: 30 }, () => rng() * 2 * Math.PI);
  let index = 0;
  let owed = 0;
  let theta = 2;
  return {
    setTheta(microvolts) {
      theta = microvolts;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    push(seconds) {
      owed += seconds * SFREQ;
      while (owed >= PACKET) {
        owed -= PACKET;
        for (const channel of ["AF7", "AF8"] as const) {
          const samples = Float64Array.from({ length: PACKET }, (_, k) => {
            const t = (index + k) / SFREQ;
            let v = theta * Math.sin(2 * Math.PI * 6 * t);
            for (let f = 1; f <= 30; f += 1)
              v += (8 / f) * Math.sin(2 * Math.PI * f * t + phase[f - 1]);
            return v + (rng() - 0.5) * 5;
          });
          for (const listener of listeners)
            listener({
              channel,
              sampleIndex: index,
              samples,
              hostMs: performance.now(),
            });
        }
        index += PACKET;
      }
    },
  };
}
