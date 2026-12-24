"use client";

/**
 * Tuning (V4-0010): two warm harmonic voices a fifth apart, the upper one detuned while
 * the person is away from the target - the gentle beating of an untuned string - coming
 * into pure resonance as they enter the target zone, while a soft octave harmonic opens
 * up above them. On screen, a luminous arc tuner needle, concentric resonance rings that
 * merge into a single golden halo in tune, and the live calibration/signal HUD.
 *
 * Sound is the feedback here, so the eyes may close. The beating is heard, never flashed
 * visually (hazard H4 WCAG 2.3.1); visual brightness follows the engine's rate-limited
 * luminance envelope.
 */

import { useTranslations } from "next-intl";
import { type RefObject, useEffect, useRef, useState } from "react";
import type { StageHudText } from "./FeedbackStage";
import { type FeedbackFrame, ease } from "./frame";
import { useFeedbackCanvas } from "./useFeedbackCanvas";

/** The lower note, A3, and the fifth above it. */
export const ROOT_HZ = 220;
export const FIFTH = 1.5;
/** How far out of tune the fifth is, fully out of target. */
export const MAX_CENTS = 12;
const VOLUME = 0.08;

/** The fifth's detuning for a level: `MAX_CENTS` at 0, in tune at 1. */
export function centsFor(level: number): number {
  return MAX_CENTS * (1 - Math.max(0, Math.min(1, level)));
}

interface Voice {
  ctx: AudioContext;
  fifth: OscillatorNode;
  fifthPartial: OscillatorNode;
  octave: GainNode;
  filter: BiquadFilterNode;
  master: GainNode;
}

function startVoice(): Voice | null {
  const Ctor =
    typeof window === "undefined"
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext);
  if (!Ctor) return null;
  const ctx = new Ctor();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.gain.setTargetAtTime(VOLUME, ctx.currentTime, 1);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 620;
  filter.connect(master);
  master.connect(ctx.destination);
  const note = (hz: number, type: OscillatorType, gain: number) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = hz;
    const g = ctx.createGain();
    g.gain.value = gain;
    osc.connect(g).connect(filter);
    osc.start();
    return { osc, g };
  };
  // Warm triangle bodies plus soft 660 Hz partial pair so the fifth's acoustic beat is
  // clear and musical without raw high-order sawtooth buzz.
  note(ROOT_HZ, "triangle", 0.42);
  note(ROOT_HZ * 3, "sine", 0.09);
  const fifth = note(ROOT_HZ * FIFTH, "triangle", 0.34).osc;
  const fifthPartial = note(ROOT_HZ * FIFTH * 2, "sine", 0.09).osc;
  fifth.detune.value = MAX_CENTS * 0.5;
  fifthPartial.detune.value = MAX_CENTS * 0.5;
  const octave = note(ROOT_HZ * 2, "sine", 0).g;
  return { ctx, fifth, fifthPartial, octave, filter, master };
}

export function TuningFeedback({
  frameRef,
  hud,
}: {
  frameRef: RefObject<FeedbackFrame>;
  hud?: StageHudText;
}) {
  const t = useTranslations("kinds.neurofeedback");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const voice = useRef<Voice | null>(null);
  const [suspended, setSuspended] = useState(false);
  const state = useRef({ level: 0.4, light: 1 });

  useEffect(() => {
    const v = startVoice();
    voice.current = v;
    if (v && v.ctx.state === "suspended") void v.ctx.resume();
    const check = setTimeout(
      () => setSuspended(v?.ctx.state === "suspended"),
      600
    );
    return () => {
      clearTimeout(check);
      if (!v) return;
      v.master.gain.setTargetAtTime(0, v.ctx.currentTime, 0.2);
      setTimeout(() => void v.ctx.close(), 800);
      voice.current = null;
    };
  }, []);

  useFeedbackCanvas(canvasRef, (ctx, w, h, dt) => {
    const f = frameRef.current;
    const s = state.current;
    // Calm neutral 0.45 during baseline so the participant hears a gentle warm interval
    // rather than maximum dissonance for 60 seconds before training begins.
    const goal = f.phase === "baseline" ? 0.45 : f.level;
    s.level = ease(s.level, goal, dt, 0.8);
    s.light = ease(s.light, f.brightness, dt, 0.3);
    const cents = centsFor(s.level);
    const v = voice.current;
    if (v) {
      const now = v.ctx.currentTime;
      v.fifth.detune.setTargetAtTime(cents, now, 0.25);
      v.fifthPartial.detune.setTargetAtTime(cents, now, 0.25);
      v.filter.frequency.setTargetAtTime(580 + 2200 * s.level, now, 0.4);
      v.octave.gain.setTargetAtTime(0.26 * s.level ** 2, now, 0.4);
    }

    ctx.fillStyle = "#06080e";
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = Math.max(0, Math.min(1, s.light));

    const cx = w / 2;
    const cy = h * 0.54;
    const R = Math.min(w, h) * 0.29;
    const harmony = Math.max(0, Math.min(1, 1 - cents / MAX_CENTS));

    // Soft radial resonance halo behind the rings
    const glow = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 1.45);
    glow.addColorStop(
      0,
      `rgba(249, 186, 74, ${(0.06 + 0.18 * harmony ** 1.5).toFixed(3)})`
    );
    glow.addColorStop(
      0.55,
      `rgba(96, 216, 232, ${(0.04 + 0.1 * harmony).toFixed(3)})`
    );
    glow.addColorStop(1, "rgba(6, 8, 14, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Precision tuner arc & ticks (-60 deg .. +60 deg)
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(
      cx,
      cy,
      R * 1.16,
      -Math.PI / 2 - Math.PI / 3,
      -Math.PI / 2 + Math.PI / 3
    );
    ctx.stroke();

    for (let k = -10; k <= 10; k++) {
      const a = -Math.PI / 2 + (k / 10) * (Math.PI / 3);
      const center = k === 0;
      const major = k % 5 === 0;
      ctx.strokeStyle = center
        ? `rgba(249, 210, 110, ${(0.45 + 0.55 * harmony).toFixed(3)})`
        : major
          ? "rgba(255,255,255,0.28)"
          : "rgba(255,255,255,0.14)";
      ctx.lineWidth = center ? 3 : major ? 2 : 1.25;
      const inner = R * (center ? 1.09 : 1.13);
      const outer = R * (center ? 1.3 : major ? 1.23 : 1.19);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
      ctx.stroke();
    }

    // Needle + pivot jewel
    const needle = -Math.PI / 2 + (cents / MAX_CENTS) * (Math.PI / 3);
    ctx.strokeStyle = `rgba(255, 248, 232, ${(0.65 + 0.3 * harmony).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(
      cx + Math.cos(needle) * R * 1.12,
      cy + Math.sin(needle) * R * 1.12
    );
    ctx.stroke();
    ctx.fillStyle = "rgba(249, 210, 110, 0.9)";
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();

    // Two harmonic rings converging into one golden resonance circle
    const apart = (cents / MAX_CENTS) * R * 0.44;
    const drawRing = (dx: number, rgb: string) => {
      ctx.strokeStyle = `rgba(${rgb}, ${(0.72 + 0.23 * harmony).toFixed(3)})`;
      ctx.lineWidth = 3.5 + 1.5 * harmony;
      ctx.beginPath();
      ctx.arc(cx + dx, cy, R * 0.56, 0, Math.PI * 2);
      ctx.stroke();
    };
    drawRing(-apart, "249, 186, 74");
    drawRing(apart, "96, 216, 232");

    // Status HUD pill (calibration progress & held reason)
    const heldText = f.held ? hud?.notes?.[f.held] : undefined;
    let statusLine: string | undefined;
    if (f.waitingForLive) statusLine = hud?.connecting;
    else if (heldText) statusLine = heldText;
    else if (f.phase === "baseline")
      statusLine = f.baselineExtended ? hud?.extended : hud?.calibrating;
    else if (f.inTarget) statusLine = hud?.onCourse;

    if (statusLine) {
      ctx.font = "500 13px ui-sans-serif, system-ui, sans-serif";
      const label =
        f.phase === "baseline" && !f.waitingForLive && !heldText
          ? `${statusLine} · ${Math.round((f.progress ?? 0) * 100)}%`
          : statusLine;
      const tw = ctx.measureText(label).width;
      const pw = tw + 28;
      const ph = 30;
      const px = cx - pw / 2;
      const py = Math.max(18, cy - R * 1.58);
      ctx.fillStyle = "rgba(10, 14, 24, 0.78)";
      ctx.strokeStyle = heldText
        ? "rgba(251, 191, 36, 0.45)"
        : "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 15);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = heldText
        ? "rgba(253, 224, 71, 0.95)"
        : "rgba(241, 245, 249, 0.9)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, cx, py + ph / 2);
    }

    ctx.globalAlpha = 1;
  });

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden
        className="absolute inset-0 h-full w-full"
      />
      {suspended && (
        <button
          type="button"
          onClick={() =>
            void voice.current?.ctx
              .resume()
              .then(() =>
                setSuspended(voice.current?.ctx.state === "suspended")
              )
          }
          className="absolute bottom-10 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-4 py-2 text-[14px] text-white/80"
        >
          {t("soundOn")}
        </button>
      )}
    </>
  );
}
