import { describe, expect, test } from "vitest";
import {
  LiveArtefactBuffer,
  bandWaveform,
  classifyLiveWindow,
} from "./artefactMonitor";

describe("artefactMonitor", () => {
  const N = 256;
  const SFREQ = 256;

  function sine(freqHz: number, ampUv: number): Float64Array {
    const out = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      out[i] = ampUv * Math.sin((2 * Math.PI * freqHz * i) / SFREQ);
    }
    return out;
  }

  function addArrays(...arrays: Float64Array[]): Float64Array {
    const out = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (const arr of arrays) s += arr[i];
      out[i] = s;
    }
    return out;
  }

  test("bandWaveform preserves 10 Hz alpha while removing 60 Hz mains hum and DC offset", () => {
    const raw = addArrays(
      sine(10, 18),
      sine(60, 110),
      new Float64Array(N).fill(420)
    );
    const cleaned = bandWaveform(raw, SFREQ, 1, 45);
    // Interior samples recover ~18 uV peak (~36 uV ptp) without the 220 uV 60 Hz hum
    let maxMid = 0;
    for (let i = 40; i < N - 40; i++) {
      maxMid = Math.max(maxMid, Math.abs(cleaned[i]));
    }
    expect(maxMid).toBeGreaterThan(12);
    expect(maxMid).toBeLessThan(26);
  });

  test("classifies 60 Hz hum on clean alpha as clean with informational mains_hum badge", () => {
    const cleanAlpha = sine(10, 14);
    const noisyEar = addArrays(cleanAlpha, sine(60, 95));
    const res = classifyLiveWindow([
      noisyEar,
      cleanAlpha,
      cleanAlpha,
      noisyEar,
    ]);
    expect(res.clean).toBe(true);
    expect(res.badFlags).toEqual([]);
    expect(res.flags).toEqual(["mains_hum"]);
  });

  test("detects symmetric frontal blink vs opposite-polarity horizontal eye movement", () => {
    const quiet = sine(10, 8);
    const bump = new Float64Array(N);
    for (let i = 90; i < 166; i++) {
      const u = (i - 90) / 76;
      bump[i] = 130 * Math.sin(Math.PI * u);
    }
    // Same sign on AF7 & AF8 -> blink
    const blinkRes = classifyLiveWindow([
      quiet,
      addArrays(quiet, bump),
      addArrays(quiet, bump),
      quiet,
    ]);
    expect(blinkRes.badFlags).toContain("blink");
    expect(blinkRes.badFlags).not.toContain("eye_movement");

    // Opposite sign on AF7 & AF8 -> eye_movement
    const negBump = bump.map((v) => -v);
    const eyeRes = classifyLiveWindow([
      quiet,
      addArrays(quiet, bump),
      addArrays(quiet, negBump),
      quiet,
    ]);
    expect(eyeRes.badFlags).toContain("eye_movement");
    expect(eyeRes.badFlags).not.toContain("blink");
  });

  test("detects jaw EMG on TP9/TP10, head motion from gyro, and flatline contact loss", () => {
    const quiet = sine(10, 8);
    const jawBurst = addArrays(quiet, sine(34, 22));
    const jawRes = classifyLiveWindow([jawBurst, quiet, quiet, jawBurst]);
    expect(jawRes.badFlags).toContain("muscle_jaw");

    const motionRes = classifyLiveWindow(
      [quiet, quiet, quiet, quiet],
      SFREQ,
      [2, 4, 18, 25, 30]
    );
    expect(motionRes.badFlags).toContain("motion");
    expect(motionRes.gyroP95Dps).toBeGreaterThan(10);

    const flat = new Float64Array(N).fill(12);
    const contactRes = classifyLiveWindow([flat, quiet, quiet, quiet]);
    expect(contactRes.badFlags).toContain("contact");
  });

  test("LiveArtefactBuffer streams packets, markers, and overlap-cleaned display traces", () => {
    const buf = new LiveArtefactBuffer();
    const alpha = Array.from(sine(10, 15));
    const channels = ["TP9", "AF7", "AF8", "TP10"] as const;
    for (let k = 0; k < 3; k++) {
      for (const channel of channels) {
        buf.pushEeg({
          channel,
          sampleIndex: k * 256,
          samples: alpha,
          hostMs: 1000 + k * 1000,
        });
      }
    }
    buf.pushMotion({ hostMs: 2800, dps: 3.2 });
    buf.addTick({ hostMs: 2900, label: "MARK blink", edge: "mark" });

    const disp = buf.readDisplayTraces();
    expect(disp.rawCentred[0].length).toBe(768);
    expect(disp.cleaned[0].length).toBe(768);
    expect(disp.ticks).toHaveLength(1);
    expect(buf.classifyLatest(3000).clean).toBe(true);
  });
});
