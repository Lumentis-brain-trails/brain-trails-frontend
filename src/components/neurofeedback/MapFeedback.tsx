"use client";

/**
 * The map (Andrea, 2026-12-12): the person's topographic brain landscape seen from above,
 * relief-shaded with iso-contours, the navigation field's flow lines drawn faintly, target
 * basin beacons, and a glowing beacon gliding smoothly along a tapered trajectory ribbon.
 *
 * It opens on the explored part of the map and the targets (`exploredBounds`, Andrea
 * 2026-12-22: the whole stored map left the person's ground small). The frame only
 * ever widens so the point never leaves the picture and the picture never re-frames back
 * and forth. Every illumination term follows the engine's rate-limited `brightness` (H4).
 */

import { type RefObject, useEffect, useMemo, useRef } from "react";
import { flowImage } from "@/lib/neurofeedback/flowImage";
import {
  type MapFrame,
  type MapGround,
  TrailBuffer,
  exploredBounds,
  fitMap,
  glide,
  wellPixels,
} from "@/lib/neurofeedback/mapView";
import type { StageHudText } from "./FeedbackStage";
import { type FeedbackFrame, ease } from "./frame";
import { useFeedbackCanvas } from "./useFeedbackCanvas";

const WARM = "249,186,74";
const COOL = "96,216,232";

export function MapFeedback({
  frameRef,
  ground,
  points,
  radius,
  lines,
  notes,
  hud,
}: {
  frameRef: RefObject<FeedbackFrame>;
  /** The stored map; null until it loads (or when there is none). */
  ground: MapGround | null;
  points: readonly (readonly number[])[];
  radius: number;
  /** The navigation field's flow lines (`flowLines`, ordered downhill), when the reward has one. */
  lines: readonly (readonly (readonly number[])[])[] | null;
  /** What to say under the map while windows are held, by `held` reason. */
  notes?: Record<string, string>;
  hud?: StageHudText;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const image = useRef<HTMLCanvasElement | null>(null);
  // frame the explored ground and the targets (not the stored map's whole extent);
  // without a map, the targets with room around them
  const bounds = useMemo(() => {
    if (ground) return exploredBounds(ground, points, radius);
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const r = radius * 6;
    return [
      Math.min(...xs) - r,
      Math.max(...xs) + r,
      Math.min(...ys) - r,
      Math.max(...ys) + r,
    ];
  }, [ground, points, radius]);

  const state = useRef({
    view: null as number[] | null,
    goal: null as number[] | null,
    at: null as [number, number] | null,
    prevAt: null as [number, number] | null,
    heading: null as [number, number] | null,
    glow: 0.3,
    light: 1,
    inZone: 0,
    trail: new TrailBuffer(radius * 0.018),
  });

  useEffect(() => {
    if (!ground || typeof document === "undefined") {
      image.current = null;
      return;
    }
    const { width, height, data } = wellPixels(ground, 4);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.putImageData(new ImageData(data, width, height), 0, 0);
    image.current = canvas;
  }, [ground]);

  // the flow lines, drawn once per field: faint white strokes that add up where they gather
  const flow = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    flow.current =
      lines && ground
        ? flowImage(lines, ground.bounds, {
            ink: [255, 255, 255],
            alpha: 0.28,
            width: 2,
            glow: true,
          })
        : null;
  }, [ground, lines]);

  useFeedbackCanvas(canvasRef, (ctx, w, h, dt, time) => {
    const f = frameRef.current;
    const s = state.current;
    s.goal = widen(s.goal ?? [...bounds], bounds);
    if (f.x !== null && f.x !== undefined && f.y !== null && f.y !== undefined)
      s.goal = reach(s.goal, f.x, f.y);
    s.view = s.view
      ? s.view.map((v, k) => ease(v, s.goal![k], dt, 0.6))
      : [...s.goal];
    const frame = fitMap(s.view, w, h, 36);

    s.glow = ease(s.glow, f.phase === "baseline" ? 0.32 : f.level, dt, 0.75);
    s.light = ease(s.light, f.brightness, dt, 0.3);
    const light = Math.max(0.2, Math.min(1, s.light));

    // Deep chart-table backdrop + subtle coordinate grid
    drawBackdrop(ctx, w, h, frame, light);

    // Relief-shaded topographic terrain
    if (image.current && ground) {
      const [x0, x1, y0, y1] = ground.bounds;
      const [px0, py1] = frame.toPx(x0, y1);
      const [px1, py0] = frame.toPx(x1, y0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.globalAlpha = 0.94 * light;
      ctx.drawImage(image.current, px0, py1, px1 - px0, py0 - py1);
      ctx.restore();
    }

    if (flow.current && ground) {
      const [x0, x1, y0, y1] = ground.bounds;
      const [px0, py1] = frame.toPx(x0, y1);
      const [px1, py0] = frame.toPx(x1, y0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.globalAlpha = light;
      ctx.drawImage(flow.current, px0, py1, px1 - px0, py0 - py1);
      ctx.restore();
    }

    // Update live position & smoothed heading vector
    if (
      f.x !== null &&
      f.y !== null &&
      f.x !== undefined &&
      f.y !== undefined
    ) {
      const nextAt = s.at
        ? glide(s.at, [f.x, f.y], dt)
        : ([f.x, f.y] as [number, number]);
      if (s.at) {
        const vx = nextAt[0] - s.at[0];
        const vy = nextAt[1] - s.at[1];
        const vLen = Math.hypot(vx, vy);
        if (vLen > radius * 1e-4) {
          const ux = vx / vLen;
          const uy = vy / vLen;
          s.heading = s.heading
            ? [
                ease(s.heading[0], ux, dt, 0.45),
                ease(s.heading[1], uy, dt, 0.45),
              ]
            : [ux, uy];
        }
      }
      s.prevAt = s.at;
      s.at = nextAt;
      s.trail.add(s.at[0], s.at[1], time);
    }

    // Check whether the person's position is inside any target radius
    const insideTarget =
      s.at !== null &&
      points.some(
        ([tx, ty]) => Math.hypot(s.at![0] - tx, s.at![1] - ty) <= radius
      );
    s.inZone = ease(s.inZone, insideTarget ? 1 : 0, dt, 0.5);

    // Target basin beacons (half-reward ring + warm illumination when entered)
    drawTargets(ctx, frame, points, radius, s.inZone, s.glow, light);

    // Tapered trajectory ribbon + live position orb
    if (s.at) {
      drawTrajectory(ctx, frame, s.trail.points, time, s.glow, light);
      drawBeacon(ctx, frame, s.at, s.heading, s.glow, s.inZone, light);
    }

    drawMapHud(ctx, w, h, f, notes, hud, light);
  });

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="absolute inset-0 h-full w-full"
    />
  );
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  frame: MapFrame,
  light: number
) {
  const bg = ctx.createRadialGradient(
    w / 2,
    h / 2,
    frame.size * 0.1,
    w / 2,
    h / 2,
    Math.max(w, h) * 0.72
  );
  bg.addColorStop(
    0,
    `rgb(${Math.round(10 * light)},${Math.round(16 * light)},${Math.round(28 * light)})`
  );
  bg.addColorStop(1, "#03050a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle chart grid inside the map frame so motion across empty ground has a reference
  ctx.save();
  ctx.strokeStyle = `rgba(160,206,235,${(0.055 * light).toFixed(3)})`;
  ctx.lineWidth = 1;
  const cells = 8;
  for (let i = 0; i <= cells; i += 1) {
    const p = (i / cells) * frame.size;
    ctx.beginPath();
    ctx.moveTo(frame.left + p, frame.top);
    ctx.lineTo(frame.left + p, frame.top + frame.size);
    ctx.moveTo(frame.left, frame.top + p);
    ctx.lineTo(frame.left + frame.size, frame.top + p);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTargets(
  ctx: CanvasRenderingContext2D,
  frame: MapFrame,
  points: readonly (readonly number[])[],
  radius: number,
  inZone: number,
  glow: number,
  light: number
) {
  ctx.save();
  ctx.globalAlpha = light;
  const rPx = Math.max(10, frame.scale(radius));

  for (const [x, y] of points) {
    const [cx, cy] = frame.toPx(x, y);

    // Soft basin glow inside the target radius
    const fill = ctx.createRadialGradient(cx, cy, 0, cx, cy, rPx * 1.15);
    fill.addColorStop(
      0,
      `rgba(${WARM},${(0.14 + 0.22 * inZone + 0.1 * glow).toFixed(3)})`
    );
    fill.addColorStop(0.7, `rgba(${COOL},${(0.06 + 0.1 * inZone).toFixed(3)})`);
    fill.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(cx, cy, rPx * 1.15, 0, Math.PI * 2);
    ctx.fill();

    // Outer dark contrast halo so ring reads cleanly on pale rims too
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(4,10,20,0.55)";
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.stroke();

    // Dashed half-reward radius ring
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1.9;
    ctx.strokeStyle =
      inZone > 0.25
        ? `rgba(${WARM},${(0.8 + 0.2 * inZone).toFixed(3)})`
        : "rgba(244,250,255,0.86)";
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Crisp target center reticle
    ctx.strokeStyle = "rgba(4,10,20,0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = inZone > 0.25 ? `rgb(${WARM})` : "#ffffff";
    ctx.beginPath();
    ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTrajectory(
  ctx: CanvasRenderingContext2D,
  frame: MapFrame,
  trail: readonly { x: number; y: number; t: number }[],
  time: number,
  glow: number,
  light: number
) {
  if (trail.length < 2) return;
  ctx.save();
  ctx.globalAlpha = light;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (let i = 1; i < trail.length; i += 1) {
    const age = Math.max(0, Math.min(1, (time - trail[i].t) / 45));
    const freshness = 1 - age;
    const [ax, ay] = frame.toPx(trail[i - 1].x, trail[i - 1].y);
    const [bx, by] = frame.toPx(trail[i].x, trail[i].y);

    // Subtle cool under-glow on recent segments
    if (freshness > 0.35) {
      ctx.strokeStyle = `rgba(${COOL},${(0.24 * freshness).toFixed(3)})`;
      ctx.lineWidth = 2.5 + 4.5 * freshness;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }

    // Tapered warm trajectory core
    ctx.strokeStyle = `rgba(${WARM},${((0.55 + 0.3 * glow) * freshness).toFixed(3)})`;
    ctx.lineWidth = 1.2 + 2.6 * freshness;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBeacon(
  ctx: CanvasRenderingContext2D,
  frame: MapFrame,
  at: [number, number],
  heading: [number, number] | null,
  glow: number,
  inZone: number,
  light: number
) {
  const [px, py] = frame.toPx(at[0], at[1]);
  ctx.save();
  ctx.globalAlpha = light;

  const r = 7 + 8.5 * glow;
  const halo = ctx.createRadialGradient(px, py, 0, px, py, r * 3.2);
  halo.addColorStop(
    0,
    `rgba(${WARM},${(0.32 + 0.52 * glow + 0.1 * inZone).toFixed(3)})`
  );
  halo.addColorStop(0.55, `rgba(${COOL},${(0.1 + 0.18 * glow).toFixed(3)})`);
  halo.addColorStop(1, `rgba(${WARM},0)`);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(px, py, r * 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Subtle forward heading nose tick so direction of travel is readable at a glance
  if (heading) {
    const hNorm = Math.hypot(heading[0], heading[1]);
    if (hNorm > 0.15) {
      const ux = heading[0] / hNorm;
      const uy = -heading[1] / hNorm;
      const tip = r * 1.35;
      ctx.strokeStyle = "rgba(255,244,216,0.85)";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(px + ux * (r * 0.6), py + uy * (r * 0.6));
      ctx.lineTo(px + ux * tip, py + uy * tip);
      ctx.stroke();
    }
  }

  // Dark contrast ring + luminous ivory-gold core
  ctx.strokeStyle = "rgba(6,12,22,0.7)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(px, py, r * 0.58, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = `rgba(255,246,224,${(0.75 + 0.25 * glow).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(px, py, r * 0.52, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawMapHud(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  frame: FeedbackFrame,
  notes: Record<string, string> | undefined,
  hud: StageHudText | undefined,
  light: number
) {
  ctx.save();
  ctx.globalAlpha = light;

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
    const pillW = Math.min(w - 32, ctx.measureText(badge).width + 32);
    const pillH = progress !== null ? 34 : 28;
    const px = (w - pillW) / 2;
    const py = 16;

    ctx.fillStyle = "rgba(8,14,24,0.68)";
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
        : "rgba(226,238,250,0.9)";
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

  const allNotes = notes ?? hud?.notes;
  const note = frame.held ? allNotes?.[frame.held] : undefined;
  if (note) {
    ctx.font = "13.5px system-ui, -apple-system, sans-serif";
    const tw = Math.min(w - 32, ctx.measureText(note).width + 28);
    const px = (w - tw) / 2;
    const py = h - 42;
    ctx.fillStyle = "rgba(8,14,24,0.75)";
    ctx.strokeStyle = `rgba(${WARM},0.35)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(px, py, tw, 28, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(255,236,198,0.92)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(note, w / 2, py + 14, tw - 18);
  }

  if (frame.phase === "training" && typeof frame.progress === "number") {
    const p = Math.max(0, Math.min(1, frame.progress));
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(0, h - 2, w, 2);
    ctx.fillStyle = `rgba(${COOL},0.45)`;
    ctx.fillRect(0, h - 2, w * p, 2);
  }

  ctx.restore();
}

/** The union of two bounds `[x0, x1, y0, y1]`. */
function widen(a: readonly number[], b: readonly number[]): number[] {
  return [
    Math.min(a[0], b[0]),
    Math.max(a[1], b[1]),
    Math.min(a[2], b[2]),
    Math.max(a[3], b[3]),
  ];
}

/** Bounds that hold `(x, y)` with a tenth of their span to spare. */
function reach(b: readonly number[], x: number, y: number): number[] {
  const m = 0.1 * Math.max(b[1] - b[0], b[3] - b[2]);
  if (x >= b[0] && x <= b[1] && y >= b[2] && y <= b[3]) return [...b];
  return widen(b, [x - m, x + m, y - m, y + m]);
}
