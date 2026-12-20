/**
 * Real-time 4-channel EEG oscilloscope buffer and live artefact / preprocessing
 * classifier for the `artefact-check` block kind.
 *
 * Mirrors the offline detectors (`pipeline/features/window_flags.py` and
 * `pipeline/cleaners/eog.py`) on a rolling 1-second window of incoming `EegPacket` and
 * `MotionSample` frames so the participant/researcher can watch:
 * 1. the raw microvolt waveform (`TP9`, `AF7`, `AF8`, `TP10`),
 * 2. the `[1, 45) Hz` band-limited waveform (drift and 50/60 Hz mains hum removed),
 * 3. which artefact detectors fire right now and how Brain Trails' live and batch
 *    pipelines handle each one.
 */

import type { EegPacket } from "@/lib/neurofeedback/engine";
import { fft, hann } from "@/lib/neurofeedback/spectrum";
import type { MotionSample } from "@/lib/neurofeedback/stillness";

export const MONITOR_CHANNELS = ["TP9", "AF7", "AF8", "TP10"] as const;
export type MonitorChannel = (typeof MONITOR_CHANNELS)[number];

/** Rolling trace duration shown on the live oscilloscope, in seconds. */
export const TRACE_WINDOW_S = 6;
const BUFFER_S = 8;

export type LiveArtefactFlag =
  | "contact"
  | "blink"
  | "eye_movement"
  | "muscle_jaw"
  | "muscle_forehead"
  | "motion"
  | "mains_hum";

export interface ChannelLiveStats {
  channel: MonitorChannel;
  rawPtpUv: number;
  inBandPtpUv: number;
  muscleRmsUv: number;
  contactLost: boolean;
}

export interface LiveClassification {
  clean: boolean;
  /** Bad flags currently active on the trailing 1 s window, plus informational `mains_hum`. */
  flags: LiveArtefactFlag[];
  /** Bad flags only (excluding informational `mains_hum` and template-correctable `blink` note). */
  badFlags: Exclude<LiveArtefactFlag, "mains_hum">[];
  gyroP95Dps: number | null;
  channels: ChannelLiveStats[];
}

export interface MonitorMarkerTick {
  hostMs: number;
  label: string;
  edge: "start" | "stop" | "mark";
}

/**
 * Reconstruct a zero-mean band-passed waveform `[lowHz, highHz)` via Hann-tapered FFT/IFFT
 * on a power-of-two window (256 samples = 1.0 s at 256 Hz).
 */
export function bandWaveform(
  samples: ArrayLike<number>,
  sfreq: number,
  lowHz: number,
  highHz: number
): Float64Array {
  const n = samples.length;
  const out = new Float64Array(n);
  if (n < 8 || (n & (n - 1)) !== 0 || !(sfreq > 0)) return out;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += samples[i];
  mean /= n;

  const w = hann(n);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = (samples[i] - mean) * w[i];
  fft(re, im);

  const df = sfreq / n;
  const half = n >> 1;
  for (let k = 0; k <= half; k++) {
    const f = k * df;
    const keep = f >= lowHz && f < highHz;
    if (!keep) {
      re[k] = 0;
      im[k] = 0;
    }
    if (k > 0 && k < half) {
      re[n - k] = re[k];
      im[n - k] = -im[k];
    }
  }
  for (let i = 0; i < n; i++) im[i] = -im[i];
  fft(re, im);
  // Undo complex IFFT `1/n` scale; gently undo Hann taper in the middle `[0.1n, 0.9n]`
  // while clamping edge gain to <= 2.5x so window boundaries never ring.
  for (let i = 0; i < n; i++) {
    const gain = Math.min(2.5, 1 / Math.max(w[i], 0.4));
    out[i] = (re[i] / n) * gain;
  }
  return out;
}

function rmsOf(values: ArrayLike<number>): number {
  if (values.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < values.length; i++) sumSq += values[i] * values[i];
  return Math.sqrt(sumSq / values.length);
}

function ptpOf(values: ArrayLike<number>): number {
  if (values.length === 0) return 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return hi - lo;
}

function hasFlatRun(values: ArrayLike<number>, minRun: number): boolean {
  if (values.length < minRun) return false;
  let run = 1;
  for (let i = 1; i < values.length; i++) {
    if (Math.abs(values[i] - values[i - 1]) < 1e-6) {
      run += 1;
      if (run >= minRun) return true;
    } else {
      run = 1;
    }
  }
  return false;
}

/**
 * Classify one trailing 1-second (256-sample) 4-channel window + optional gyro magnitudes
 * using the same physical thresholds as `pipeline/features/window_flags.py` and
 * `pipeline/cleaners/eog.py`.
 */
export function classifyLiveWindow(
  window4ch: readonly Float64Array[],
  sfreq = 256,
  gyroSpeedsDps: readonly number[] = []
): LiveClassification {
  const n = window4ch[0]?.length ?? 0;
  const fftN = n >= 256 ? 256 : n >= 128 ? 128 : 0;
  const channels: ChannelLiveStats[] = [];
  let anyMainsHum = false;
  let anyContact = false;
  let jawMuscle = false;
  let foreheadMuscle = false;

  const eogTraces: Float64Array[] = [];

  for (let ch = 0; ch < 4; ch++) {
    const raw = window4ch[ch] ?? new Float64Array(0);
    const slice = fftN > 0 ? raw.subarray(raw.length - fftN) : raw;
    const rawPtp = ptpOf(slice);
    const inBand =
      fftN > 0 ? bandWaveform(slice, sfreq, 1, 45) : new Float64Array(0);
    const muscleBand =
      fftN > 0 ? bandWaveform(slice, sfreq, 25, 45) : new Float64Array(0);
    const eogBand =
      fftN > 0 ? bandWaveform(slice, sfreq, 0.5, 8) : new Float64Array(0);
    eogTraces.push(eogBand);

    const inBandPtp = fftN > 0 ? ptpOf(inBand) : rawPtp;
    const inBandStd = fftN > 0 ? rmsOf(inBand) : 0;
    const muscleRms = fftN > 0 ? rmsOf(muscleBand) : 0;
    const flatSamples = Math.max(4, Math.round(0.25 * sfreq));
    const contactLost =
      slice.length < 16 ||
      !Number.isFinite(rawPtp) ||
      rawPtp >= 500 ||
      hasFlatRun(slice, flatSamples) ||
      (fftN > 0 && inBandStd < 0.4);

    if (contactLost) anyContact = true;
    if (!contactLost && rawPtp > 110 && rawPtp > inBandPtp * 1.6) {
      anyMainsHum = true;
    }
    if (!contactLost && muscleRms >= 9.0) {
      if (ch === 0 || ch === 3) jawMuscle = true;
      else foreheadMuscle = true;
    }

    channels.push({
      channel: MONITOR_CHANNELS[ch],
      rawPtpUv: Math.round(rawPtp * 10) / 10,
      inBandPtpUv: Math.round(inBandPtp * 10) / 10,
      muscleRmsUv: Math.round(muscleRms * 10) / 10,
      contactLost,
    });
  }

  // Frontal EOG signatures on AF7 (ch 1) and AF8 (ch 2) inside 0.5-8 Hz (`eog.py`):
  // - Blink: AF7 and AF8 move together in same polarity, frontal mean peak >= 50 uV,
  //   symmetry `small / large >= 0.33`.
  // - Horizontal eye movement: `|AF8 - AF7| >= 40 uV` and `>= 2.0 * |mean|` at peak.
  let hasBlink = false;
  let hasEyeMovement = false;
  const af7 = eogTraces[1];
  const af8 = eogTraces[2];
  if (
    af7 &&
    af8 &&
    af7.length > 0 &&
    !channels[1].contactLost &&
    !channels[2].contactLost
  ) {
    // Check central 80% of the Hann-reconstructed window where amplitude is exact.
    const lo = Math.floor(af7.length * 0.1);
    const hi = Math.ceil(af7.length * 0.9);
    let peakMeanIdx = lo;
    let peakMeanAbs = 0;
    let peakDiffIdx = lo;
    let peakDiffAbs = 0;
    for (let i = lo; i < hi; i++) {
      const m = Math.abs(0.5 * (af7[i] + af8[i]));
      const d = Math.abs(af8[i] - af7[i]);
      if (m > peakMeanAbs) {
        peakMeanAbs = m;
        peakMeanIdx = i;
      }
      if (d > peakDiffAbs) {
        peakDiffAbs = d;
        peakDiffIdx = i;
      }
    }
    if (peakMeanAbs >= 50) {
      const l = af7[peakMeanIdx];
      const r = af8[peakMeanIdx];
      if (Math.sign(l) === Math.sign(r) && l !== 0) {
        const small = Math.min(Math.abs(l), Math.abs(r));
        const large = Math.max(Math.abs(l), Math.abs(r));
        if (small >= 0.33 * large) hasBlink = true;
      }
    }
    if (peakDiffAbs >= 40) {
      const meanAtDiff = Math.abs(0.5 * (af7[peakDiffIdx] + af8[peakDiffIdx]));
      if (peakDiffAbs >= 2.0 * meanAtDiff) hasEyeMovement = true;
    }
  }

  let gyroP95Dps: number | null = null;
  let hasMotion = false;
  if (gyroSpeedsDps.length >= 3) {
    const sorted = [...gyroSpeedsDps].sort((a, b) => a - b);
    const idx = Math.min(
      sorted.length - 1,
      Math.floor(0.95 * (sorted.length - 1))
    );
    gyroP95Dps = Math.round(sorted[idx] * 10) / 10;
    if (gyroP95Dps > 10.0) hasMotion = true;
  }

  const badFlags: Exclude<LiveArtefactFlag, "mains_hum">[] = [];
  if (anyContact) badFlags.push("contact");
  if (hasBlink) badFlags.push("blink");
  if (hasEyeMovement) badFlags.push("eye_movement");
  if (jawMuscle) badFlags.push("muscle_jaw");
  if (foreheadMuscle) badFlags.push("muscle_forehead");
  if (hasMotion) badFlags.push("motion");

  const flags: LiveArtefactFlag[] = [...badFlags];
  if (anyMainsHum) flags.push("mains_hum");

  return {
    clean: badFlags.length === 0,
    flags,
    badFlags,
    gyroP95Dps,
    channels,
  };
}

/**
 * Rolling 4-channel stream buffer for the live oscilloscope and 1-second classifier.
 */
export class LiveArtefactBuffer {
  private sfreq = 256;
  private capacity = 256 * BUFFER_S;
  private raw: Float64Array[] = Array.from(
    { length: 4 },
    () => new Float64Array(this.capacity)
  );
  private writePos = 0;
  private totalSamples = 0;
  private lastPacketHostMs = 0;
  private gyro: { hostMs: number; dps: number }[] = [];
  private ticks: MonitorMarkerTick[] = [];
  /** Cached `[1, 45) Hz` band-limited copy of the latest `TRACE_WINDOW_S` seconds. */
  private cleanedCache: { atSample: number; traces: Float64Array[] } | null =
    null;

  pushEeg(packet: EegPacket, nowHostMs = performance.now()): void {
    if (packet.sfreq > 0 && packet.sfreq !== this.sfreq) {
      this.sfreq = packet.sfreq;
      this.capacity = Math.max(512, Math.round(packet.sfreq * BUFFER_S));
      this.raw = Array.from(
        { length: 4 },
        () => new Float64Array(this.capacity)
      );
      this.writePos = 0;
      this.totalSamples = 0;
      this.cleanedCache = null;
    }
    const len = packet.samples[0]?.length ?? 0;
    if (len === 0) return;
    for (let s = 0; s < len; s++) {
      for (let ch = 0; ch < 4; ch++) {
        this.raw[ch][this.writePos] = packet.samples[ch]?.[s] ?? 0;
      }
      this.writePos = (this.writePos + 1) % this.capacity;
      this.totalSamples += 1;
    }
    this.lastPacketHostMs = packet.receivedAtMs || nowHostMs;
  }

  pushMotion(sample: MotionSample): void {
    this.gyro.push({ hostMs: sample.tMs, dps: sample.dps });
    const cutoff = sample.tMs - BUFFER_S * 1000;
    while (this.gyro.length > 0 && this.gyro[0].hostMs < cutoff) {
      this.gyro.shift();
    }
  }

  addTick(tick: MonitorMarkerTick): void {
    this.ticks.push(tick);
    const cutoff = tick.hostMs - BUFFER_S * 1500;
    while (this.ticks.length > 0 && this.ticks[0].hostMs < cutoff) {
      this.ticks.shift();
    }
  }

  get sampleCount(): number {
    return this.totalSamples;
  }

  get rate(): number {
    return this.sfreq;
  }

  /** Read the trailing `count` raw samples for all 4 channels in chronological order. */
  readRecentRaw(count: number): Float64Array[] {
    const available = Math.min(count, this.totalSamples, this.capacity);
    return this.raw.map((buf) => {
      const out = new Float64Array(available);
      const start =
        (this.writePos - available + this.capacity * 2) % this.capacity;
      for (let i = 0; i < available; i++) {
        out[i] = buf[(start + i) % this.capacity];
      }
      return out;
    });
  }

  /**
   * Read the trailing `TRACE_WINDOW_S` seconds of both median-centred raw traces and
   * `[1, 45) Hz` band-limited cleaned traces (overlapping 256-sample Hann blocks).
   */
  readDisplayTraces(): {
    rawCentred: Float64Array[];
    cleaned: Float64Array[];
    lastHostMs: number;
    ticks: readonly MonitorMarkerTick[];
  } {
    const targetN = Math.round(this.sfreq * TRACE_WINDOW_S);
    const raw = this.readRecentRaw(targetN);
    const n = raw[0]?.length ?? 0;
    const rawCentred = raw.map((arr) => {
      if (arr.length === 0) return arr;
      let sum = 0;
      for (let i = 0; i < arr.length; i++) sum += arr[i];
      const mean = sum / arr.length;
      const c = new Float64Array(arr.length);
      for (let i = 0; i < arr.length; i++) c[i] = arr[i] - mean;
      return c;
    });

    if (
      this.cleanedCache &&
      this.totalSamples - this.cleanedCache.atSample < 16 &&
      this.cleanedCache.traces[0]?.length === n
    ) {
      return {
        rawCentred,
        cleaned: this.cleanedCache.traces,
        lastHostMs: this.lastPacketHostMs,
        ticks: this.ticks,
      };
    }

    // Overlap-blend 256-sample `[1, 45) Hz` blocks with 128-sample hop for a seamless trace.
    const block = 256;
    const hop = 128;
    const cleaned = raw.map((arr) => {
      if (arr.length < block) {
        const short = new Float64Array(arr.length);
        if (arr.length >= 128) {
          const head = bandWaveform(arr.subarray(0, 128), this.sfreq, 1, 45);
          short.set(head, 0);
          if (arr.length > 128) {
            const tail = bandWaveform(
              arr.subarray(arr.length - 128),
              this.sfreq,
              1,
              45
            );
            short.set(tail, arr.length - 128);
          }
        }
        return short;
      }
      const acc = new Float64Array(arr.length);
      const weight = new Float64Array(arr.length);
      const win = hann(block);
      for (let start = 0; start + block <= arr.length; start += hop) {
        const seg = bandWaveform(
          arr.subarray(start, start + block),
          this.sfreq,
          1,
          45
        );
        for (let i = 0; i < block; i++) {
          const w = Math.max(0.05, win[i]);
          acc[start + i] += seg[i] * w;
          weight[start + i] += w;
        }
      }
      // Cover any trailing tail `< hop` at the right edge
      const tailStart = arr.length - block;
      const tailSeg = bandWaveform(
        arr.subarray(tailStart, tailStart + block),
        this.sfreq,
        1,
        45
      );
      for (let i = 0; i < block; i++) {
        const w = Math.max(0.05, win[i]);
        acc[tailStart + i] += tailSeg[i] * w;
        weight[tailStart + i] += w;
      }
      for (let i = 0; i < arr.length; i++) {
        if (weight[i] > 0) acc[i] /= weight[i];
      }
      return acc;
    });

    this.cleanedCache = { atSample: this.totalSamples, traces: cleaned };
    return {
      rawCentred,
      cleaned,
      lastHostMs: this.lastPacketHostMs,
      ticks: this.ticks,
    };
  }

  /** Classify the most recent 1-second window of EEG + gyroscope samples. */
  classifyLatest(nowHostMs = performance.now()): LiveClassification {
    const winSamples = Math.max(256, Math.round(this.sfreq));
    const recent = this.readRecentRaw(winSamples);
    const refMs = this.lastPacketHostMs || nowHostMs;
    const recentGyro = this.gyro
      .filter((g) => g.hostMs >= refMs - 1100)
      .map((g) => g.dps);
    return classifyLiveWindow(recent, this.sfreq, recentGyro);
  }
}
