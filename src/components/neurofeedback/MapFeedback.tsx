"use client";

/**
 * The map (Andrea, 2026-12-12): the person's brain landscape seen from above, filling
 * the stage, with the targets ringed, the navigation field's flow lines drawn faintly, and
 * one point - where they are, the mean of the last four windows - gliding from window
 * to window and leaving a fading trail. The point glows as the engine's level rises and
 * dims as it falls; its light follows the luminance the engine allows (H4), as every
 * picture's does. The map itself never changes during the block.
 *
 * Drawn on a canvas from the stored map the targets were chosen on (`GET /landscape`),
 * never with Plotly: one image of the wells, made once, and a few strokes a frame.
 * Before the map loads, or without one, the stage shows the point on black around the
 * targets.
 *
 * During the baseline the map is shown still, without the point: the person rests
 * their eyes on the picture they will train on while the start is measured (Andrea,
 * 2026-12-23), and the point appears when the feedback begins.
 *
 * It opens on the explored part of the map and the targets (`exploredBounds`, Andrea
 * 2026-12-22: the whole stored map left the person's ground small). The frame only
 * ever widens: a window the live service places beyond the stored map's
 * bounds (the map grows during the session) widens it, eased over a second or two, so
 * the point never leaves the picture and the picture never re-frames back and forth.
 */

import { type RefObject, useEffect, useMemo, useRef } from "react";
import { flowImage } from "@/lib/neurofeedback/flowImage";
import {
  type MapGround,
  TrailBuffer,
  exploredBounds,
  fitMap,
  glide,
  wellPixels,
} from "@/lib/neurofeedback/mapView";
import { type FeedbackFrame, ease } from "./frame";
import { useFeedbackCanvas } from "./useFeedbackCanvas";

const WARM = "249,186,74";

export function MapFeedback({
  frameRef,
  ground,
  points,
  radius,
  lines,
  notes,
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
    /** The frame drawn now, and the widest it must reach (grow-only). */
    view: null as number[] | null,
    goal: null as number[] | null,
    at: null as [number, number] | null,
    glow: 0.3,
    light: 1,
    trail: new TrailBuffer(radius * 0.02),
  });

  useEffect(() => {
    if (!ground || typeof document === "undefined") {
      image.current = null;
      return;
    }
    const { width, height, data } = wellPixels(ground);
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
    const frame = fitMap(s.view, w, h);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);

    if (image.current && ground) {
      const [x0, x1, y0, y1] = ground.bounds;
      const [px0, py1] = frame.toPx(x0, y1);
      const [px1, py0] = frame.toPx(x1, y0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.globalAlpha = 0.9;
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
      ctx.drawImage(flow.current, px0, py1, px1 - px0, py0 - py1);
      ctx.restore();
    }

    // the targets: a ring at the radius, where the reward is half its best
    ctx.setLineDash([5, 6]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    for (const [x, y] of points) {
      const [cx, cy] = frame.toPx(x, y);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(6, frame.scale(radius)), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // during the baseline the map is still: no point, no trail (the start is measured)
    const resting = f.phase === "baseline";
    if (
      !resting &&
      f.x !== null &&
      f.y !== null &&
      f.x !== undefined &&
      f.y !== undefined
    ) {
      s.at = s.at ? glide(s.at, [f.x, f.y], dt) : [f.x, f.y];
      s.trail.add(s.at[0], s.at[1], time);
    }
    s.glow = ease(s.glow, f.phase === "baseline" ? 0.3 : f.level, dt, 0.8);
    s.light = ease(s.light, f.brightness, dt, 0.3);
    // why the windows are held: the point still moves, the reward waits
    const note = f.held ? notes?.[f.held] : undefined;
    if (note) {
      ctx.save();
      ctx.font = "14px system-ui, sans-serif";
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.textAlign = "center";
      ctx.fillText(note, w / 2, h - 18);
      ctx.restore();
    }
    if (!s.at) return;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, s.light));
    const trail = s.trail.points;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 1; i < trail.length; i += 1) {
      const age = (time - trail[i].t) / 45;
      ctx.strokeStyle = `rgba(${WARM},${(0.65 * (1 - age)).toFixed(3)})`;
      ctx.lineWidth = 2.5;
      const [ax, ay] = frame.toPx(trail[i - 1].x, trail[i - 1].y);
      const [bx, by] = frame.toPx(trail[i].x, trail[i].y);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    const [px, py] = frame.toPx(s.at[0], s.at[1]);
    const r = 7 + 9 * s.glow;
    const halo = ctx.createRadialGradient(px, py, 0, px, py, r * 3);
    halo.addColorStop(0, `rgba(${WARM},${(0.25 + 0.55 * s.glow).toFixed(3)})`);
    halo.addColorStop(1, `rgba(${WARM},0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(px, py, r * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,244,220,${(0.6 + 0.4 * s.glow).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="absolute inset-0 h-full w-full"
    />
  );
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
