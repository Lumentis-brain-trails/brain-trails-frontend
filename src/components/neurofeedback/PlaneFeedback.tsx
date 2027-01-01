"use client";

/**
 * The plane (V4-0010): taxis down a lit twilight runway during baseline calibration,
 * rotates for liftoff as training begins, climbs through layered cloud decks into the
 * upper sky as the person heads toward (or holds within) their target state, and glides
 * gently lower when they drift away.
 *
 * Every illumination term is bounded by the engine's rate-limited `brightness` (H4), so
 * the scene never flashes or brightens faster than WCAG 2.3.1 allows.
 */

import { type RefObject, useRef } from "react";
import type { StageHudText } from "./FeedbackStage";
import { type FeedbackFrame, ease } from "./frame";
import { useFeedbackCanvas } from "./useFeedbackCanvas";

const WARM = "249,186,74";
const COOL = "96,216,232";
/** Seconds for the altitude to cover most of a change. */
const TAU_S = 0.75;
const TRAIL_MAX = 140;

interface Cloud {
  x: number;
  band: number;
  width: number;
  height: number;
  layer: 0 | 1;
}

const CLOUDS: readonly Cloud[] = [
  { x: 0.12, band: 0.26, width: 0.24, height: 0.048, layer: 0 },
  { x: 0.48, band: 0.38, width: 0.3, height: 0.055, layer: 0 },
  { x: 0.82, band: 0.22, width: 0.22, height: 0.042, layer: 0 },
  { x: 0.26, band: 0.52, width: 0.28, height: 0.05, layer: 1 },
  { x: 0.68, band: 0.62, width: 0.34, height: 0.06, layer: 1 },
  { x: 1.04, band: 0.45, width: 0.25, height: 0.046, layer: 1 },
];

const STARS: readonly [number, number, number][] = [
  [0.08, 0.11, 1.3],
  [0.19, 0.07, 1.0],
  [0.31, 0.16, 1.5],
  [0.44, 0.09, 1.1],
  [0.58, 0.14, 1.4],
  [0.71, 0.06, 1.2],
  [0.83, 0.18, 1.0],
  [0.92, 0.1, 1.5],
  [0.64, 0.24, 0.9],
  [0.24, 0.25, 1.1],
];

export function PlaneFeedback({
  frameRef,
  hud,
  reducedMotion = false,
}: {
  frameRef: RefObject<FeedbackFrame>;
  hud?: StageHudText;
  reducedMotion?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const state = useRef({
    alt: 0,
    light: 0.7,
    pitch: 0,
    scroll: 0,
    cloudScroll: 0,
    inGlow: 0,
    trail: [] as { y: number; glow: number }[],
  });

  useFeedbackCanvas(canvasRef, (ctx, w, h, dt, time) => {
    const f = frameRef.current;
    const s = state.current;
    // During baseline the aircraft taxis and spools up slightly near the end of
    // calibration; during training `level` in [0, 1] maps smoothly so neutral (0.5)
    // cruises comfortably aloft and only level ~ 0 touches back down on the runway.
    const baseProg = Math.max(0, Math.min(1, f.progress ?? 0));
    const goal =
      f.phase === "baseline"
        ? 0.015 * baseProg
        : f.level <= 0.02
          ? (f.level / 0.02) * 0.06
          : 0.06 + 0.94 * smoothstep(f.level);

    const before = s.alt;
    s.alt = ease(s.alt, goal, dt, TAU_S);
    s.light = ease(s.light, f.brightness, dt, 0.3);
    s.inGlow = ease(s.inGlow, f.inTarget ? 1 : 0, dt, 0.6);

    const climb = dt > 0 ? (s.alt - before) / dt : 0;
    const targetPitch =
      f.phase === "baseline" && baseProg > 0.88
        ? 0.05 * ((baseProg - 0.88) / 0.12)
        : Math.max(-0.24, Math.min(0.32, climb * 1.45));
    s.pitch = ease(s.pitch, targetPitch, dt, 0.28);

    const motionScale = reducedMotion ? 0.15 : 1;
    const speed =
      (f.phase === "baseline" ? 45 + 65 * baseProg : 95 + 210 * s.alt) *
      motionScale;
    s.scroll = (s.scroll + dt * speed) % 10_000;
    s.cloudScroll = (s.cloudScroll + dt * speed * 0.38) % (w * 1.4 || 1);

    const light = Math.max(0.18, Math.min(1, s.light));
    // As the aircraft climbs, the camera rises with it so the runway drops away smoothly
    const cameraLift = Math.max(0, s.alt - 0.15) * h * 0.26;
    const horizon = h * 0.78 + cameraLift;

    drawSky(ctx, w, h, horizon, s.alt, light);
    drawStars(ctx, w, h, s.alt, light);
    drawRidges(ctx, w, horizon, s.scroll, s.alt, light);
    drawRunway(ctx, w, h, horizon, s.scroll, s.alt, light);
    drawClouds(ctx, w, h, s.cloudScroll, s.alt, light, 0);

    const size = Math.max(84, Math.min(168, w * 0.135));
    const planeX = w * 0.42;
    const bob = reducedMotion
      ? 0
      : Math.sin(time * 1.35) * size * 0.018 * s.alt;
    const planeY = h * 0.78 - size * 0.19 - s.alt * h * 0.56 + bob;

    s.trail.unshift({ y: planeY, glow: s.inGlow });
    if (s.trail.length > TRAIL_MAX) s.trail.pop();

    drawContrail(ctx, planeX, size, s.alt, s.trail, light, reducedMotion);
    drawAircraft(
      ctx,
      planeX,
      planeY,
      size,
      s.pitch,
      s.alt,
      s.inGlow,
      light,
      time
    );
    drawClouds(ctx, w, h, s.cloudScroll * 1.35, s.alt, light, 1);

    drawAltimeter(ctx, w, h, s.alt, climb, f.phase, s.inGlow, light);
    drawStageHud(ctx, w, h, f, hud, light);
  });

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="absolute inset-0 h-full w-full"
    />
  );
}

function smoothstep(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function drawSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizon: number,
  alt: number,
  light: number
) {
  const sky = ctx.createLinearGradient(0, 0, 0, Math.min(h * 1.15, horizon));
  // Higher altitude deepens the upper stratosphere and warms the lower horizon glow
  const topR = Math.round((6 + 6 * (1 - alt)) * light);
  const topG = Math.round((11 + 14 * alt) * light);
  const topB = Math.round((24 + 28 * alt) * light);
  const midR = Math.round((14 + 18 * alt) * light);
  const midG = Math.round((26 + 34 * alt) * light);
  const midB = Math.round((48 + 46 * alt) * light);
  const horR = Math.round((34 + 54 * alt) * light);
  const horG = Math.round((46 + 48 * alt) * light);
  const horB = Math.round((68 + 38 * alt) * light);
  sky.addColorStop(0, `rgb(${topR},${topG},${topB})`);
  sky.addColorStop(0.62, `rgb(${midR},${midG},${midB})`);
  sky.addColorStop(1, `rgb(${horR},${horG},${horB})`);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Subtle golden-cyan atmospheric horizon bloom
  if (horizon < h * 1.25) {
    const bloom = ctx.createRadialGradient(
      w * 0.48,
      horizon,
      10,
      w * 0.48,
      horizon,
      w * 0.65
    );
    bloom.addColorStop(0, `rgba(${WARM},${(0.08 + 0.14 * alt) * light})`);
    bloom.addColorStop(0.45, `rgba(${COOL},${(0.05 + 0.08 * alt) * light})`);
    bloom.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, w, h);
  }
}

function drawStars(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  alt: number,
  light: number
) {
  if (alt < 0.25) return;
  const alpha = Math.min(0.65, (alt - 0.25) * 0.9) * light;
  ctx.fillStyle = `rgba(226,242,255,${alpha.toFixed(3)})`;
  for (const [sx, sy, r] of STARS) {
    ctx.beginPath();
    ctx.arc(sx * w, sy * h, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRidges(
  ctx: CanvasRenderingContext2D,
  w: number,
  horizon: number,
  scroll: number,
  alt: number,
  light: number
) {
  if (horizon > ctx.canvas.height + 80) return;
  const fade = Math.max(0, 1 - alt * 1.15);
  if (fade <= 0.01) return;
  for (let layer = 0; layer < 2; layer += 1) {
    const parallax = scroll * (layer === 0 ? 0.08 : 0.18);
    const amp = (layer === 0 ? 34 : 20) * (0.7 + 0.3 * fade);
    const base = horizon - (layer === 0 ? 8 : 0);
    ctx.fillStyle =
      layer === 0
        ? `rgba(${Math.round(18 * light)},${Math.round(28 * light)},${Math.round(46 * light)},${(0.75 * fade).toFixed(3)})`
        : `rgba(${Math.round(12 * light)},${Math.round(18 * light)},${Math.round(30 * light)},${(0.9 * fade).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, horizon + 4);
    for (let x = 0; x <= w + 24; x += 24) {
      const u = (x + parallax) * 0.0045 + layer * 2.1;
      const ridge =
        Math.sin(u) * amp * 0.55 +
        Math.sin(u * 2.3 + 1.3) * amp * 0.28 +
        Math.cos(u * 0.6) * amp * 0.25;
      ctx.lineTo(x, base - Math.abs(ridge));
    }
    ctx.lineTo(w, horizon + 4);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRunway(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizon: number,
  scroll: number,
  alt: number,
  light: number
) {
  if (horizon >= h) return;
  // Ground deck below horizon
  const deck = ctx.createLinearGradient(0, horizon, 0, h);
  const g0 = Math.round(14 * light);
  const g1 = Math.round(6 * light);
  deck.addColorStop(0, `rgb(${g0},${g0 + 4},${g0 + 10})`);
  deck.addColorStop(1, `rgb(${g1},${g1 + 2},${g1 + 5})`);
  ctx.fillStyle = deck;
  ctx.fillRect(0, horizon, w, h - horizon);

  const groundVis = Math.max(0, 1 - alt * 1.45);
  ctx.strokeStyle = `rgba(180,214,238,${(0.22 * light).toFixed(3)})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  ctx.lineTo(w, horizon);
  ctx.stroke();

  if (groundVis <= 0.02) return;

  // Far & near runway edge rails + warm edge lights
  const nearY = horizon + Math.min(38, (h - horizon) * 0.34);
  const farY = horizon + 5;
  ctx.strokeStyle = `rgba(148,186,214,${(0.18 * groundVis * light).toFixed(3)})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, farY);
  ctx.lineTo(w, farY);
  ctx.moveTo(0, nearY);
  ctx.lineTo(w, nearY);
  ctx.stroke();

  // Centerline dashes
  const centreY = (farY + nearY) * 0.5;
  const dashPeriod = 64;
  const offset = scroll % dashPeriod;
  ctx.strokeStyle = `rgba(235,244,255,${(0.34 * groundVis * light).toFixed(3)})`;
  ctx.lineWidth = 2.2;
  for (let dx = -offset; dx < w; dx += dashPeriod) {
    ctx.beginPath();
    ctx.moveTo(dx, centreY);
    ctx.lineTo(dx + 28, centreY);
    ctx.stroke();
  }

  // Soft warm runway edge beacons
  const lightPeriod = 96;
  const lOff = scroll % lightPeriod;
  for (let dx = -lOff; dx < w; dx += lightPeriod) {
    ctx.fillStyle = `rgba(${WARM},${(0.45 * groundVis * light).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(dx, nearY, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(${COOL},${(0.28 * groundVis * light).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(dx + 32, farY, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawClouds(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cloudScroll: number,
  alt: number,
  light: number,
  layer: 0 | 1
) {
  if (alt < 0.08) return;
  const vis = Math.min(1, (alt - 0.08) / 0.35);
  const span = w * 1.4;
  for (const c of CLOUDS) {
    if (c.layer !== layer) continue;
    const rawX =
      ((((c.x * span - cloudScroll) % span) + span) % span) - w * 0.2;
    const cy = h * (c.band + alt * 0.22);
    if (cy > h * 0.92) continue;
    const cw = c.width * w;
    const ch = c.height * h;
    const alpha = (layer === 0 ? 0.11 : 0.075) * vis * light;
    const grad = ctx.createRadialGradient(
      rawX,
      cy,
      ch * 0.1,
      rawX,
      cy,
      cw * 0.55
    );
    grad.addColorStop(0, `rgba(210,235,252,${alpha.toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(130,185,220,${(alpha * 0.55).toFixed(3)})`);
    grad.addColorStop(1, "rgba(90,140,180,0)");
    ctx.save();
    ctx.translate(rawX, cy);
    ctx.scale(1, ch / Math.max(1, cw * 0.5));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, cw * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawContrail(
  ctx: CanvasRenderingContext2D,
  planeX: number,
  size: number,
  alt: number,
  trail: readonly { y: number; glow: number }[],
  light: number,
  reducedMotion: boolean
) {
  if (trail.length < 2 || alt <= 0.025) return;
  const step = reducedMotion ? 1.4 : 2.2 + 3.8 * alt;
  const tailX = planeX - size * 0.48;
  const vis = Math.min(1, (alt - 0.025) * 5) * light;
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 1; i < trail.length; i += 1) {
    const fade = 1 - i / trail.length;
    const g = trail[i].glow;
    const x0 = tailX - (i - 1) * step;
    const x1 = tailX - i * step;
    if (x1 < -20) break;
    // Outer soft cyan wake
    ctx.strokeStyle = `rgba(${COOL},${(fade * fade * (0.28 + 0.22 * g) * vis).toFixed(3)})`;
    ctx.lineWidth = 2.2 + 4.5 * (1 - fade) * (0.5 + 0.5 * g);
    ctx.beginPath();
    ctx.moveTo(x0, trail[i - 1].y + size * 0.02);
    ctx.lineTo(x1, trail[i].y + size * 0.02);
    ctx.stroke();
    // Warm golden inner filament when in target
    if (g > 0.05) {
      ctx.strokeStyle = `rgba(${WARM},${(fade * 0.42 * g * vis).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x0, trail[i - 1].y + size * 0.02);
      ctx.lineTo(x1, trail[i].y + size * 0.02);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Sleek side-3/4 aerodynamic aircraft with retractable gear, canopy sheen, and turbine glow. */
function drawAircraft(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  pitch: number,
  alt: number,
  inGlow: number,
  light: number,
  time: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-pitch);
  ctx.globalAlpha = light;

  const L = size;
  const H = size * 0.135;

  // Ambient aura around the aircraft when climbing / in target
  if (alt > 0.04 || inGlow > 0.05) {
    const auraR = L * (0.62 + 0.18 * inGlow);
    const aura = ctx.createRadialGradient(0, 0, L * 0.05, 0, 0, auraR);
    aura.addColorStop(
      0,
      `rgba(${WARM},${(0.1 + 0.16 * inGlow) * Math.min(1, alt * 3 + 0.3)})`
    );
    aura.addColorStop(0.55, `rgba(${COOL},${0.05 + 0.08 * inGlow})`);
    aura.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far wingtip (perspective depth above fuselage)
  ctx.fillStyle = `rgba(56,148,176,0.72)`;
  ctx.beginPath();
  ctx.moveTo(-L * 0.02, -H * 0.25);
  ctx.lineTo(L * 0.15, -H * 0.22);
  ctx.lineTo(-L * 0.08, -H * 1.15);
  ctx.lineTo(-L * 0.17, -H * 1.15);
  ctx.closePath();
  ctx.fill();

  // Retractable landing gear (smoothly folds into fuselage as alt climbs 0 -> 0.14)
  const gearOut = Math.max(0, 1 - alt / 0.14);
  if (gearOut > 0.02) {
    ctx.save();
    ctx.globalAlpha = light * gearOut;
    ctx.strokeStyle = "rgba(210,225,240,0.75)";
    ctx.lineWidth = Math.max(1.3, L * 0.014);
    const drop = H * 0.92 * gearOut;
    for (const gx of [-L * 0.08, L * 0.24]) {
      ctx.beginPath();
      ctx.moveTo(gx, H * 0.35);
      ctx.lineTo(gx - L * 0.01, H * 0.35 + drop);
      ctx.stroke();
      ctx.fillStyle = "#1b2432";
      ctx.beginPath();
      ctx.arc(
        gx - L * 0.01,
        H * 0.35 + drop + H * 0.16,
        H * 0.22,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();
  }

  // Tail exhaust / engine glow
  const thrust = 0.35 + 0.65 * Math.max(alt, inGlow * 0.8);
  const plume = ctx.createRadialGradient(
    -L * 0.5,
    0,
    1,
    -L * 0.54,
    0,
    L * (0.12 + 0.1 * thrust)
  );
  plume.addColorStop(0, "rgba(255,246,214,0.92)");
  plume.addColorStop(0.45, `rgba(${WARM},0.65)`);
  plume.addColorStop(1, `rgba(${COOL},0)`);
  ctx.fillStyle = plume;
  ctx.beginPath();
  ctx.ellipse(
    -L * 0.53,
    0,
    L * (0.1 + 0.08 * thrust),
    H * (0.36 + 0.16 * thrust),
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Swept vertical tail fin + dorsal fillet
  const finGrad = ctx.createLinearGradient(
    -L * 0.5,
    -H * 2.35,
    -L * 0.2,
    -H * 0.3
  );
  finGrad.addColorStop(0, `rgb(${COOL})`);
  finGrad.addColorStop(1, "rgb(44,126,158)");
  ctx.fillStyle = finGrad;
  ctx.beginPath();
  ctx.moveTo(-L * 0.45, -H * 0.3);
  ctx.lineTo(-L * 0.53, -H * 2.35);
  ctx.lineTo(-L * 0.4, -H * 2.35);
  ctx.lineTo(-L * 0.22, -H * 0.32);
  ctx.closePath();
  ctx.fill();

  // Sculpted fuselage with warm golden-ivory dorsal gradient
  const bodyGrad = ctx.createLinearGradient(0, -H * 0.62, 0, H * 0.58);
  bodyGrad.addColorStop(0, "rgb(255,232,178)");
  bodyGrad.addColorStop(0.48, `rgb(${WARM})`);
  bodyGrad.addColorStop(1, "rgb(176,114,28)");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-L * 0.5, -H * 0.22);
  ctx.quadraticCurveTo(-L * 0.2, -H * 0.58, L * 0.22, -H * 0.54);
  ctx.quadraticCurveTo(L * 0.44, -H * 0.48, L * 0.52, -H * 0.02);
  ctx.quadraticCurveTo(L * 0.46, H * 0.46, L * 0.24, H * 0.5);
  ctx.lineTo(-L * 0.45, H * 0.32);
  ctx.closePath();
  ctx.fill();

  // Cockpit glass canopy
  const canopy = ctx.createLinearGradient(
    L * 0.14,
    -H * 0.52,
    L * 0.38,
    -H * 0.05
  );
  canopy.addColorStop(0, "rgba(210,248,255,0.92)");
  canopy.addColorStop(0.55, `rgba(${COOL},0.75)`);
  canopy.addColorStop(1, "rgba(18,42,68,0.88)");
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.moveTo(L * 0.13, -H * 0.46);
  ctx.quadraticCurveTo(L * 0.28, -H * 0.58, L * 0.41, -H * 0.2);
  ctx.quadraticCurveTo(L * 0.3, -H * 0.08, L * 0.13, -H * 0.16);
  ctx.closePath();
  ctx.fill();

  // Cabin accent stripe & illuminated cabin windows
  ctx.strokeStyle = `rgba(${COOL},0.55)`;
  ctx.lineWidth = Math.max(1, H * 0.09);
  ctx.beginPath();
  ctx.moveTo(-L * 0.42, H * 0.04);
  ctx.lineTo(L * 0.36, H * 0.04);
  ctx.stroke();

  ctx.fillStyle = "rgba(255,248,224,0.78)";
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath();
    ctx.roundRect(
      -L * 0.24 + i * L * 0.068,
      -H * 0.24,
      L * 0.036,
      H * 0.2,
      H * 0.07
    );
    ctx.fill();
  }

  // Near swept main wing + winglet
  const wingGrad = ctx.createLinearGradient(0, H * 0.06, -L * 0.2, H * 1.65);
  wingGrad.addColorStop(0, "rgb(142,232,246)");
  wingGrad.addColorStop(1, "rgb(42,132,164)");
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-L * 0.05, H * 0.08);
  ctx.lineTo(L * 0.16, H * 0.08);
  ctx.lineTo(-L * 0.15, H * 1.58);
  ctx.lineTo(-L * 0.26, H * 1.58);
  ctx.closePath();
  ctx.fill();

  // Horizontal tailplane
  ctx.fillStyle = "rgba(116,216,232,0.86)";
  ctx.beginPath();
  ctx.moveTo(-L * 0.36, H * 0.06);
  ctx.lineTo(-L * 0.25, H * 0.06);
  ctx.lineTo(-L * 0.43, H * 0.72);
  ctx.lineTo(-L * 0.5, H * 0.72);
  ctx.closePath();
  ctx.fill();

  // Gentle non-flashing wingtip navigation light (smoothly breathing well below 0.3 Hz)
  const navGlow = 0.65 + 0.35 * Math.sin(time * 1.6);
  ctx.fillStyle = `rgba(255,235,180,${(0.85 * navGlow).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(-L * 0.2, H * 1.56, Math.max(1.8, H * 0.16), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Right-side minimal vertical altimeter scale with climb chevron. */
function drawAltimeter(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  alt: number,
  climb: number,
  phase: FeedbackFrame["phase"],
  inGlow: number,
  light: number
) {
  if (w < 320 || h < 220) return;
  const x = w - 34;
  const top = h * 0.2;
  const bottom = h * 0.78;
  const span = bottom - top;

  ctx.save();
  ctx.globalAlpha = light;

  // Rail
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x, bottom);
  ctx.stroke();

  // Ticks at 0, 25, 50, 75, 100%
  for (let i = 0; i <= 4; i += 1) {
    const ty = bottom - (i / 4) * span;
    ctx.strokeStyle =
      i === 2 ? "rgba(255,255,255,0.34)" : "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - 6, ty);
    ctx.lineTo(x + 6, ty);
    ctx.stroke();
  }

  // Filled altitude column
  const fillY = bottom - Math.max(0, Math.min(1, alt)) * span;
  const barGrad = ctx.createLinearGradient(0, bottom, 0, top);
  barGrad.addColorStop(0, `rgba(${COOL},0.65)`);
  barGrad.addColorStop(1, `rgba(${WARM},0.95)`);
  ctx.strokeStyle = barGrad;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(x, bottom);
  ctx.lineTo(x, fillY);
  ctx.stroke();

  // Marker pip
  ctx.fillStyle =
    phase === "baseline"
      ? "rgba(200,222,240,0.8)"
      : inGlow > 0.3
        ? `rgb(${WARM})`
        : `rgb(${COOL})`;
  ctx.beginPath();
  ctx.arc(x, fillY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Climb / descent indicator chevron
  if (phase === "training" && Math.abs(climb) > 0.012) {
    const dir = climb > 0 ? -1 : 1;
    ctx.strokeStyle =
      climb > 0 ? `rgba(${WARM},0.9)` : "rgba(170,205,228,0.65)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x - 4.5, fillY + dir * 11 - dir * 3);
    ctx.lineTo(x, fillY + dir * 11 - dir * 7);
    ctx.lineTo(x + 4.5, fillY + dir * 11 - dir * 3);
    ctx.stroke();
  }

  ctx.restore();
}

/** Calm top/bottom HUD pill for baseline calibration, live connection, and held-signal hints. */
function drawStageHud(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  frame: FeedbackFrame,
  hud: StageHudText | undefined,
  light: number
) {
  ctx.save();
  ctx.globalAlpha = light;

  // Top status pill during live connection or baseline calibration
  let badge: string | undefined;
  let progress: number | null = null;
  if (frame.waitingForLive && hud?.connecting) {
    badge = hud.connecting;
  } else if (frame.phase === "baseline") {
    const label = frame.baselineExtended
      ? (hud?.extended ?? hud?.calibrating)
      : hud?.calibrating;
    progress = Math.max(0, Math.min(1, frame.progress ?? 0));
    if (label) badge = `${label} · ${Math.round(progress * 100)}%`;
  } else if (frame.inTarget && hud?.onCourse && !frame.held) {
    badge = hud.onCourse;
  }

  if (badge) {
    ctx.font = "500 13px system-ui, -apple-system, sans-serif";
    const metrics = ctx.measureText(badge);
    const padX = 16;
    const pillW = Math.min(w - 32, metrics.width + padX * 2);
    const pillH = progress !== null ? 34 : 28;
    const px = (w - pillW) / 2;
    const py = 20;

    ctx.fillStyle = "rgba(8,14,24,0.62)";
    ctx.strokeStyle =
      frame.inTarget && frame.phase === "training"
        ? `rgba(${WARM},0.48)`
        : "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle =
      frame.inTarget && frame.phase === "training"
        ? "rgba(255,238,198,0.95)"
        : "rgba(226,238,250,0.88)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(badge, w / 2, py + (progress !== null ? 14 : pillH / 2));

    if (progress !== null) {
      const barW = pillW - 28;
      const barX = (w - barW) / 2;
      const barY = py + 25;
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, 3, 2);
      ctx.fill();
      ctx.fillStyle = `rgba(${COOL},0.85)`;
      ctx.beginPath();
      ctx.roundRect(barX, barY, Math.max(3, barW * progress), 3, 2);
      ctx.fill();
    }
  }

  // Bottom held-signal guidance note
  const note = frame.held ? hud?.notes?.[frame.held] : undefined;
  if (note) {
    ctx.font = "13.5px system-ui, -apple-system, sans-serif";
    const tw = Math.min(w - 32, ctx.measureText(note).width + 28);
    const px = (w - tw) / 2;
    const py = h - 46;
    ctx.fillStyle = "rgba(8,14,24,0.72)";
    ctx.strokeStyle = `rgba(${WARM},0.35)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(px, py, tw, 28, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(255,236,198,0.9)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(note, w / 2, py + 14, tw - 18);
  }

  // Subtle training progress hairline along the bottom edge
  if (frame.phase === "training" && typeof frame.progress === "number") {
    const p = Math.max(0, Math.min(1, frame.progress));
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(0, h - 2, w, 2);
    ctx.fillStyle = `rgba(${COOL},0.45)`;
    ctx.fillRect(0, h - 2, w * p, 2);
  }

  ctx.restore();
}
