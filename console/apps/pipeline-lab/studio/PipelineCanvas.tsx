"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { cn } from "@/components/ui";
import {
  PORT_COLORS,
  STEP_META,
  canConnectKinds,
  connectStepsInDag,
  describeStepIo,
  disconnectStepsInDag,
  foundationModelAdvisory,
  humanStepBadge,
  nodeAt,
  removeStepFromDag,
  wirePath,
  type DagLayout,
  type DagOrientation,
  type PortType,
  type Step,
  type StepCategory,
  type StepKind,
} from "./lib/dag";

/** MIME type carried by palette step drag-and-drop gestures. */
export const STEP_DRAG_TYPE = "application/x-lumentis-step";

/** Distinct emerald accent for the Data Cohort card (separate from Clean's warm trail-a). */
export const COHORT_TINT = "#34d399";

/** Each lane's colour along the Lumentis warm-to-cool trail ramp. */
export const CATEGORY_TINT: Record<StepCategory, string> = {
  clean: "var(--trail-a)",
  cut: "color-mix(in srgb, var(--trail-a) 55%, var(--trail-b))",
  describe: "var(--trail-b)",
  map: "color-mix(in srgb, var(--trail-b) 45%, var(--trail-c))",
  dynamics: "var(--trail-c)",
  test: "var(--trail-d)",
};

interface Wire {
  from: string;
  kind: StepKind;
  x1: number;
  y1: number;
  x: number;
  y: number;
}

/** Bespoke vector neuroscience glyph for each pipeline lane (plus the Data root). */
function LaneGlyph({
  lane,
  color,
}: {
  lane: StepCategory | "data";
  color: string;
}) {
  const common = {
    fill: "none",
    stroke: color,
    strokeWidth: 1.65,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  switch (lane) {
    case "data":
      return (
        <g {...common}>
          <ellipse cx={13} cy={8.5} rx={5.5} ry={2.4} />
          <path d="M 7.5 8.5 V 13 C 7.5 14.3 9.9 15.4 13 15.4 C 16.1 15.4 18.5 14.3 18.5 13 V 8.5" />
          <path d="M 7.5 13 V 17.2 C 7.5 18.5 9.9 19.6 13 19.6 C 16.1 19.6 18.5 18.5 18.5 17.2 V 13" />
        </g>
      );
    case "clean":
      return (
        <g {...common}>
          <path d="M 6.5 13.5 C 8.5 8.5, 10.5 8.5, 13 13.5 C 15.5 18.5, 17.5 18.5, 19.5 13.5" />
          <path d="M 16.8 7.2 L 17.8 9.2 M 18.8 8.2 L 16.8 8.2" />
        </g>
      );
    case "cut":
      return (
        <g {...common}>
          <path d="M 9 7.5 H 7 V 18.5 H 9" />
          <path d="M 17 7.5 H 19 V 18.5 H 17" />
          <path d="M 13 8.5 V 17.5" strokeDasharray="2 2" />
        </g>
      );
    case "describe":
      return (
        <g {...common}>
          <path d="M 8 17.5 V 12.5" />
          <path d="M 11.5 17.5 V 8.5" />
          <path d="M 15 17.5 V 10.5" />
          <path d="M 18.5 17.5 V 14" />
        </g>
      );
    case "map":
      return (
        <g {...common}>
          <path d="M 8.5 16.5 L 13 8.5 L 17.5 16.5 Z" strokeOpacity={0.75} />
          <circle cx={13} cy={8.5} r={1.6} fill={color} />
          <circle cx={8.5} cy={16.5} r={1.6} fill={color} />
          <circle cx={17.5} cy={16.5} r={1.6} fill={color} />
        </g>
      );
    case "dynamics":
      return (
        <g {...common}>
          <path d="M 7.5 16.5 C 8.5 9.5, 16 8.5, 18 13.5" />
          <path d="M 15.6 13.8 L 18.2 14 L 18.4 11.4" />
        </g>
      );
    case "test":
      return (
        <g {...common}>
          <path d="M 6.5 17.5 C 9.5 17.5, 10.5 8.5, 13 8.5 C 15.5 8.5, 16.5 17.5, 19.5 17.5" />
          <path
            d="M 13 8.5 V 17.5"
            strokeOpacity={0.45}
            strokeDasharray="2 2"
          />
        </g>
      );
  }
}

export interface CanvasActiveSample {
  id: string;
  colorHex: string;
  person: string;
  label?: string | null;
  steps: Record<string, Record<string, unknown>>;
}

function formatSampleAtStep(
  view: Record<string, unknown> | undefined
): string | null {
  if (!view) return null;
  if (typeof view.ball === "number") {
    return `ball #${view.ball} · mass ${view.ball_mass ?? "?"} · d/r ${view.distance_over_radius ?? "?"}`;
  }
  if (Array.isArray(view.xy)) {
    return `xy (${view.xy.join(", ")}) · dim ${view.dim ?? 2}`;
  }
  if (view.named && typeof view.named === "object") {
    const entries = Object.entries(view.named as Record<string, number>).slice(
      0,
      2
    );
    if (entries.length > 0) {
      return entries.map(([k, v]) => `${k}=${v}`).join(" · ");
    }
  }
  if (Array.isArray(view.values)) {
    const head = (view.values as number[]).slice(0, 3).join(", ");
    return `dim ${view.dim ?? "?"} · [${head}…]`;
  }
  const rest = Object.entries(view)
    .filter(([k, v]) => k !== "unit" && v !== null && v !== undefined)
    .slice(0, 2);
  if (rest.length > 0) {
    return rest.map(([k, v]) => `${k}=${String(v)}`).join(" · ");
  }
  return null;
}

/**
 * Interactive topological neural workbench: constellation blueprint backdrop, drag-to-pan
 * and free-form node dragging, expandable obsidian-glass cards with exact IN -> OUT data
 * contracts, 3-layer glowing fiber-optic cables, and live random cohort sample tracing.
 */
export function PipelineCanvas({
  steps,
  layout,
  orientation = "horizontal",
  onToggleOrientation,
  expandedIds,
  onToggleExpand,
  onToggleExpandAll,
  allExpanded = false,
  activeSample = null,
  selectedId,
  draggingKind,
  zoom = 1,
  onZoomChange,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  runActive = false,
  nextKinds = [],
  onAddNext,
  dataLabel,
  dataSub,
  onSelectData,
  onSelect,
  onSteps,
  onDropKind,
}: {
  steps: readonly Step[];
  layout: DagLayout;
  orientation?: DagOrientation;
  onToggleOrientation?: () => void;
  expandedIds?: ReadonlySet<string>;
  onToggleExpand?: (id: string) => void;
  onToggleExpandAll?: () => void;
  allExpanded?: boolean;
  activeSample?: CanvasActiveSample | null;
  selectedId: string | null;
  draggingKind: StepKind | null;
  zoom?: number;
  onZoomChange?: (nextZoom: number) => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onZoomReset?: () => void;
  runActive?: boolean;
  nextKinds?: readonly StepKind[];
  onAddNext?: (kind: StepKind) => void;
  dataLabel?: string;
  dataSub?: string;
  onSelectData?: () => void;
  onSelect: (id: string | null) => void;
  onSteps: (next: Step[]) => void;
  onDropKind: (kind: StepKind, onNodeId: string | undefined) => void;
}) {
  const t = useTranslations("console.pipelineLab.studio.canvas");
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [wire, setWire] = useState<Wire | null>(null);
  const [edgeId, setEdgeId] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [offsets, setOffsets] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [navMode, setNavMode] = useState<"auto" | "pan" | "cards">("auto");
  const [dragPan, setDragPan] = useState<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    tapNodeId?: string | null;
  } | null>(null);
  const [dragNode, setDragNode] = useState<{
    id: string;
    startX: number;
    startY: number;
    origDx: number;
    origDy: number;
  } | null>(null);
  const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(
    new Map()
  );
  const pinchRef = useRef<{
    startDist: number;
    startZoom: number;
    startMidX: number;
    startMidY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const wasPannedRef = useRef(false);

  const isVert = orientation === "vertical";
  const positionedNodes = layout.nodes.map((n) => {
    const off = offsets[n.step.id];
    return off ? { ...n, x: n.x + off.x, y: n.y + off.y } : n;
  });
  const nodePosById = new Map(positionedNodes.map((n) => [n.step.id, n]));
  const liveEdges = layout.edges.map((e) => {
    const src = nodePosById.get(e.fromId);
    const dst = nodePosById.get(e.toId);
    if (!src || !dst) return e;
    const x1 = isVert ? src.x + src.width / 2 : src.x + src.width;
    const y1 = isVert ? src.y + src.height : src.y + src.height / 2;
    const x2 = isVert ? dst.x + dst.width / 2 : dst.x;
    const y2 = isVert ? dst.y : dst.y + dst.height / 2;
    return {
      ...e,
      x1,
      y1,
      x2,
      y2,
      mx: (x1 + x2) / 2,
      my: (y1 + y2) / 2,
      pathD: wirePath(x1, y1, x2, y2, orientation),
    };
  });
  const liveSourceEdges = (layout.sourceEdges ?? []).map((se) => {
    const dst = nodePosById.get(se.toId);
    if (!dst || !layout.sourceNode) return se;
    const x1 = isVert
      ? layout.sourceNode.x + layout.sourceNode.width / 2
      : layout.sourceNode.x + layout.sourceNode.width;
    const y1 = isVert
      ? layout.sourceNode.y + layout.sourceNode.height
      : layout.sourceNode.y + layout.sourceNode.height / 2;
    const x2 = isVert ? dst.x + dst.width / 2 : dst.x;
    const y2 = isVert ? dst.y : dst.y + dst.height / 2;
    return {
      ...se,
      x1,
      y1,
      x2,
      y2,
      pathD: wirePath(x1, y1, x2, y2, orientation),
    };
  });
  const liveLayout: DagLayout = {
    ...layout,
    nodes: positionedNodes,
    edges: liveEdges,
    sourceEdges: liveSourceEdges,
  };
  const hasCustomOffsets = Object.keys(offsets).length > 0;
  const hasCustomView =
    hasCustomOffsets || pan.x !== 0 || pan.y !== 0 || zoom !== 1;

  function toSvg(clientX: number, clientY: number): { x: number; y: number } {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM?.();
    if (!svg || !ctm) return { x: clientX, y: clientY };
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }

  const hovered = hoverId ? steps.find((s) => s.id === hoverId) : undefined;
  const dropOnHovered =
    draggingKind !== null &&
    hovered !== undefined &&
    canConnectKinds(hovered.kind, draggingKind);

  function isCandidate(step: Step): boolean {
    if (wire)
      return step.id !== wire.from && canConnectKinds(wire.kind, step.kind);
    if (draggingKind) return canConnectKinds(step.kind, draggingKind);
    return false;
  }

  function portLabel(port: PortType): string {
    return t(`ports.${port}`);
  }

  const edge = liveEdges.find((e) => e.id === edgeId);
  const safeZoom = Math.max(0.45, Math.min(2.2, zoom || 1));
  const viewWidth = layout.width / safeZoom;
  const viewHeight = layout.height / safeZoom;
  const viewBoxX = (layout.width - viewWidth) / 2 - pan.x;
  const viewBoxY = (layout.height - viewHeight) / 2 - pan.y;
  const panStep = Math.round(110 / safeZoom);

  function screenToSvgScale(): { sx: number; sy: number } {
    const ctm = svgRef.current?.getScreenCTM?.();
    if (ctm && Math.abs(ctm.a) > 1e-4 && Math.abs(ctm.d) > 1e-4) {
      return { sx: Math.abs(ctm.a), sy: Math.abs(ctm.d) };
    }
    return { sx: safeZoom, sy: safeZoom };
  }

  function panBy(dx: number, dy: number) {
    setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
  }

  function resetAllView() {
    setOffsets({});
    setPan({ x: 0, y: 0 });
    onZoomReset?.();
  }

  function clearPointerGestures(pointerId?: number) {
    if (pointerId !== undefined) {
      activeTouchesRef.current.delete(pointerId);
    } else {
      activeTouchesRef.current.clear();
    }
    if (activeTouchesRef.current.size < 2) {
      pinchRef.current = null;
    }
    setDragNode(null);
    setDragPan(null);
  }

  return (
    <div
      data-testid="pipeline-canvas"
      tabIndex={0}
      onWheel={(e) => {
        if (!(e.ctrlKey || e.metaKey) || !onZoomChange) return;
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        onZoomChange(safeZoom * factor);
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "ArrowUp") {
          panBy(0, panStep);
          e.preventDefault();
          return;
        }
        if (e.key === "ArrowDown") {
          panBy(0, -panStep);
          e.preventDefault();
          return;
        }
        if (e.key === "ArrowLeft") {
          panBy(panStep, 0);
          e.preventDefault();
          return;
        }
        if (e.key === "ArrowRight") {
          panBy(-panStep, 0);
          e.preventDefault();
          return;
        }
        if (e.key === "+" || e.key === "=") {
          onZoomIn?.();
          e.preventDefault();
          return;
        }
        if (e.key === "-" || e.key === "_") {
          onZoomOut?.();
          e.preventDefault();
          return;
        }
        if (e.key === "0") {
          resetAllView();
          e.preventDefault();
          return;
        }
        if (e.key !== "Delete" && e.key !== "Backspace") return;
        if (edge) {
          onSteps(disconnectStepsInDag(steps, edge.fromId, edge.toId));
          setEdgeId(null);
        } else if (selectedId) {
          onSteps(removeStepFromDag(steps, selectedId));
          onSelect(null);
        }
        e.preventDefault();
      }}
      onDragOver={(e) => {
        if (!draggingKind && !e.dataTransfer.types.includes(STEP_DRAG_TYPE))
          return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        setOver(true);
        const p = toSvg(e.clientX, e.clientY);
        setHoverId(nodeAt(liveLayout, p.x, p.y)?.step.id ?? null);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setOver(false);
        setHoverId(null);
      }}
      onDrop={(e) => {
        const kind = (e.dataTransfer.getData(STEP_DRAG_TYPE) ||
          draggingKind) as StepKind | null;
        setOver(false);
        setHoverId(null);
        if (!kind || !(kind in STEP_META)) return;
        e.preventDefault();
        const p = toSvg(e.clientX, e.clientY);
        onDropKind(kind, nodeAt(liveLayout, p.x, p.y)?.step.id);
      }}
      className={cn(
        "relative mt-3 overflow-hidden rounded-2xl border shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_16px_48px_rgba(0,0,0,0.28)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--trail-b)]/50",
        over
          ? "border-[var(--trail-b)] ring-1 ring-[var(--trail-b)]/40"
          : "border-hairline-strong/80"
      )}
      style={{
        background:
          "radial-gradient(ellipse at 50% 42%, rgba(56,189,248,0.08) 0%, rgba(167,139,250,0.05) 42%, transparent 76%), linear-gradient(160deg, color-mix(in srgb, var(--surface) 88%, #050811), color-mix(in srgb, var(--surface-2) 82%, #070c18))",
      }}
    >
      <svg
        ref={svgRef}
        role="img"
        aria-label={t("graphLabel")}
        width="100%"
        viewBox={`${viewBoxX} ${viewBoxY} ${viewWidth} ${viewHeight}`}
        preserveAspectRatio="xMidYMid meet"
        style={{
          width: "100%",
          height: Math.min(Math.max(layout.height, 400), 620),
          display: "block",
          touchAction: "none",
        }}
        className={cn(
          "touch-none select-none",
          dragPan
            ? "cursor-grabbing"
            : navMode === "pan"
              ? "cursor-grab"
              : "cursor-default"
        )}
        onPointerDown={(e) => {
          wasPannedRef.current = false;
          if (e.pointerType === "touch") {
            activeTouchesRef.current.set(e.pointerId, {
              x: e.clientX,
              y: e.clientY,
            });
            if (activeTouchesRef.current.size === 2) {
              const pts = [...activeTouchesRef.current.values()];
              const dist = Math.hypot(
                pts[1]!.x - pts[0]!.x,
                pts[1]!.y - pts[0]!.y
              );
              pinchRef.current = {
                startDist: Math.max(dist, 12),
                startZoom: safeZoom,
                startMidX: (pts[0]!.x + pts[1]!.x) / 2,
                startMidY: (pts[0]!.y + pts[1]!.y) / 2,
                origPanX: pan.x,
                origPanY: pan.y,
              };
              setDragNode(null);
              setDragPan(null);
              return;
            }
          }
          const tag = (e.target as Element).getAttribute("data-bg");
          if (
            e.target === e.currentTarget ||
            tag === "canvas-grid" ||
            navMode === "pan"
          ) {
            setEdgeId(null);
            svgRef.current?.setPointerCapture?.(e.pointerId);
            setDragPan({
              pointerId: e.pointerId,
              startClientX: e.clientX,
              startClientY: e.clientY,
              origX: pan.x,
              origY: pan.y,
            });
          }
        }}
        onPointerMove={(e) => {
          if (
            e.pointerType === "touch" &&
            activeTouchesRef.current.has(e.pointerId)
          ) {
            activeTouchesRef.current.set(e.pointerId, {
              x: e.clientX,
              y: e.clientY,
            });
            if (activeTouchesRef.current.size === 2 && pinchRef.current) {
              wasPannedRef.current = true;
              const pts = [...activeTouchesRef.current.values()];
              const dist = Math.hypot(
                pts[1]!.x - pts[0]!.x,
                pts[1]!.y - pts[0]!.y
              );
              const midX = (pts[0]!.x + pts[1]!.x) / 2;
              const midY = (pts[0]!.y + pts[1]!.y) / 2;
              if (onZoomChange) {
                onZoomChange(
                  pinchRef.current.startZoom *
                    (dist / pinchRef.current.startDist)
                );
              }
              const { sx, sy } = screenToSvgScale();
              setPan({
                x:
                  pinchRef.current.origPanX +
                  (midX - pinchRef.current.startMidX) / sx,
                y:
                  pinchRef.current.origPanY +
                  (midY - pinchRef.current.startMidY) / sy,
              });
              return;
            }
          }
          if (dragNode) {
            const p = toSvg(e.clientX, e.clientY);
            setOffsets((prev) => ({
              ...prev,
              [dragNode.id]: {
                x: dragNode.origDx + (p.x - dragNode.startX),
                y: dragNode.origDy + (p.y - dragNode.startY),
              },
            }));
            return;
          }
          if (dragPan) {
            const dxClient = e.clientX - dragPan.startClientX;
            const dyClient = e.clientY - dragPan.startClientY;
            if (Math.hypot(dxClient, dyClient) > 6) {
              wasPannedRef.current = true;
            }
            const { sx, sy } = screenToSvgScale();
            setPan({
              x: dragPan.origX + dxClient / sx,
              y: dragPan.origY + dyClient / sy,
            });
            return;
          }
          if (!wire) return;
          const p = toSvg(e.clientX, e.clientY);
          setWire({ ...wire, x: p.x, y: p.y });
        }}
        onPointerUp={(e) => {
          activeTouchesRef.current.delete(e.pointerId);
          if (activeTouchesRef.current.size < 2) {
            pinchRef.current = null;
          }
          if (dragNode) {
            setDragNode(null);
            return;
          }
          if (dragPan) {
            if (!wasPannedRef.current && dragPan.tapNodeId) {
              onSelect(dragPan.tapNodeId);
              setEdgeId(null);
            }
            setDragPan(null);
            return;
          }
          if (!wire) return;
          const p = toSvg(e.clientX, e.clientY);
          const target = nodeAt(liveLayout, p.x, p.y);
          if (target && target.step.id !== wire.from) {
            onSteps(connectStepsInDag(steps, wire.from, target.step.id));
            onSelect(target.step.id);
          }
          setWire(null);
        }}
        onPointerCancel={(e) => {
          clearPointerGestures(e.pointerId);
          setWire(null);
        }}
      >
        <defs>
          {/* Two-scale constellation blueprint grid that pans & zooms with the graph */}
          <pattern
            id="studio-grid-minor"
            width={24}
            height={24}
            patternUnits="userSpaceOnUse"
          >
            <circle
              cx={12}
              cy={12}
              r={0.85}
              style={{ fill: "var(--hairline-strong)" }}
              fillOpacity={0.55}
            />
          </pattern>
          <pattern
            id="studio-grid-major"
            width={120}
            height={120}
            patternUnits="userSpaceOnUse"
          >
            <rect width={120} height={120} fill="url(#studio-grid-minor)" />
            <path
              d="M 12 8 V 16 M 8 12 H 16"
              style={{ stroke: "var(--hairline-strong)" }}
              strokeWidth={0.9}
              strokeOpacity={0.65}
            />
          </pattern>

          {/* Clipped rounded shapes & top aurora washes per node */}
          {layout.sourceNode && (
            <>
              <clipPath id="clip-node-__data__">
                <rect
                  width={layout.sourceNode.width}
                  height={layout.sourceNode.height}
                  rx={18}
                />
              </clipPath>
              <linearGradient id="wash-__data__" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  style={{ stopColor: COHORT_TINT, stopOpacity: 0.25 }}
                />
                <stop
                  offset="100%"
                  style={{ stopColor: COHORT_TINT, stopOpacity: 0 }}
                />
              </linearGradient>
            </>
          )}
          {positionedNodes.map((n) => {
            const tint = CATEGORY_TINT[STEP_META[n.step.kind].category];
            const cid = n.step.id.replace(/[^a-zA-Z0-9_-]/g, "_");
            return (
              <g key={`defs-${cid}`}>
                <clipPath id={`clip-node-${cid}`}>
                  <rect width={n.width} height={n.height} rx={18} />
                </clipPath>
                <linearGradient
                  id={`wash-node-${cid}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    style={{
                      stopColor: tint,
                      stopOpacity: n.step.id === selectedId ? 0.28 : 0.16,
                    }}
                  />
                  <stop
                    offset="100%"
                    style={{ stopColor: tint, stopOpacity: 0 }}
                  />
                </linearGradient>
              </g>
            );
          })}
          {liveEdges.map((e, idx) => {
            const srcNode = nodePosById.get(e.fromId);
            const srcTint = srcNode
              ? CATEGORY_TINT[STEP_META[srcNode.step.kind].category]
              : e.color;
            return (
              <linearGradient
                key={`grad-edge-${idx}`}
                id={`grad-edge-${idx}`}
                gradientUnits="userSpaceOnUse"
                x1={e.x1}
                y1={e.y1}
                x2={e.x2}
                y2={e.y2}
              >
                <stop offset="0%" style={{ stopColor: srcTint }} />
                <stop offset="100%" style={{ stopColor: e.color }} />
              </linearGradient>
            );
          })}
        </defs>

        {/* Infinite-feel constellation backdrop */}
        <rect
          data-bg="canvas-grid"
          x={-3000}
          y={-3000}
          width={9000}
          height={9000}
          fill="url(#studio-grid-major)"
        />

        {/* Data Source -> Root Step luminous cables */}
        {liveSourceEdges.map((se) => (
          <g key={se.id}>
            <path
              d={se.pathD}
              fill="none"
              style={{ stroke: se.color }}
              strokeWidth={7}
              strokeOpacity={0.08}
              strokeLinecap="round"
            />
            <path
              d={se.pathD}
              fill="none"
              style={{ stroke: se.color }}
              strokeWidth={1.8}
              strokeDasharray="6 5"
              strokeOpacity={0.68}
              strokeLinecap="round"
            />
            <path
              d={se.pathD}
              fill="none"
              stroke={activeSample ? activeSample.colorHex : "#ffffff"}
              strokeWidth={activeSample ? 2.8 : 1.8}
              strokeDasharray="6 52"
              strokeLinecap="round"
              strokeOpacity={activeSample ? 0.95 : 0.45}
              className="studio-wire-flow pointer-events-none"
            />
          </g>
        ))}

        {/* 3-Layer Fiber-Optic Neural Cables between Steps */}
        {liveEdges.map((e, idx) => {
          const isSelected = e.id === edgeId;
          const isConnectedToSelected =
            e.fromId === selectedId || e.toId === selectedId;
          return (
            <g key={e.id}>
              {/* Outer atmospheric aura */}
              <path
                d={e.pathD}
                fill="none"
                style={{ stroke: e.color }}
                strokeWidth={isSelected ? 12 : isConnectedToSelected ? 10 : 8}
                strokeOpacity={
                  isSelected ? 0.28 : isConnectedToSelected ? 0.2 : 0.09
                }
                strokeLinecap="round"
              />
              {/* Gradient fiber core */}
              <path
                d={e.pathD}
                fill="none"
                stroke={`url(#grad-edge-${idx})`}
                strokeWidth={
                  isSelected ? 3.4 : isConnectedToSelected ? 2.5 : 2.1
                }
                strokeOpacity={isSelected ? 1 : 0.86}
                strokeLinecap="round"
              />
              {/* Travelling synaptic light packet (tinted in activeSample color when tracing a cohort sample!) */}
              <path
                d={e.pathD}
                fill="none"
                stroke={activeSample ? activeSample.colorHex : "#ffffff"}
                strokeWidth={activeSample ? 3 : 2.2}
                strokeDasharray={activeSample ? "12 44" : "9 54"}
                strokeLinecap="round"
                strokeOpacity={
                  activeSample
                    ? 0.96
                    : runActive
                      ? 0.92
                      : isConnectedToSelected
                        ? 0.72
                        : 0.45
                }
                className="studio-wire-flow pointer-events-none"
              />
              {/* Subtle wire data-type micro-pill */}
              {!isSelected && (
                <g
                  transform={`translate(${e.mx},${e.my})`}
                  className="pointer-events-none"
                >
                  <rect
                    x={-28}
                    y={-8}
                    width={56}
                    height={16}
                    rx={8}
                    style={{
                      fill: "color-mix(in srgb, var(--surface) 88%, #050811)",
                      stroke: e.color,
                    }}
                    strokeOpacity={0.45}
                    strokeWidth={0.9}
                  />
                  <text
                    y={3.2}
                    textAnchor="middle"
                    style={{ fill: e.color }}
                    fontSize={8.5}
                    fontWeight={600}
                  >
                    {portLabel(e.portType)}
                  </text>
                </g>
              )}
              {/* Wide invisible click hit-target */}
              <path
                data-testid={`edge-${e.id}`}
                d={e.pathD}
                fill="none"
                stroke="transparent"
                strokeWidth={16}
                className="cursor-pointer"
                onClick={(ev) => {
                  ev.stopPropagation();
                  setEdgeId(isSelected ? null : e.id);
                }}
              >
                <title>{t("wireTitle", { from: e.fromId, to: e.toId })}</title>
              </path>
            </g>
          );
        })}

        {edge && (
          <g
            data-testid="edge-remove"
            transform={`translate(${edge.mx},${edge.my})`}
            className="cursor-pointer"
            onClick={(ev) => {
              ev.stopPropagation();
              onSteps(disconnectStepsInDag(steps, edge.fromId, edge.toId));
              setEdgeId(null);
            }}
          >
            <circle
              r={12}
              style={{ fill: "var(--surface)" }}
              stroke="#fb7185"
              strokeWidth={1.6}
            />
            <path
              d="M -4 -4 L 4 4 M 4 -4 L -4 4"
              stroke="#fb7185"
              strokeWidth={1.8}
              strokeLinecap="round"
            />
            <title>{t("wireRemove")}</title>
          </g>
        )}

        {/* Data Source Root Card (Column 0) */}
        {layout.sourceNode && (
          <g
            data-testid="node-__data__"
            transform={`translate(${layout.sourceNode.x},${layout.sourceNode.y})`}
            onPointerDown={(ev) => {
              const shouldPan =
                navMode === "pan" ||
                (navMode === "auto" && ev.pointerType === "touch");
              if (!shouldPan) return;
              ev.stopPropagation();
              wasPannedRef.current = false;
              activeTouchesRef.current.set(ev.pointerId, {
                x: ev.clientX,
                y: ev.clientY,
              });
              svgRef.current?.setPointerCapture?.(ev.pointerId);
              setDragPan({
                pointerId: ev.pointerId,
                startClientX: ev.clientX,
                startClientY: ev.clientY,
                origX: pan.x,
                origY: pan.y,
              });
            }}
            onClick={() => {
              if (wasPannedRef.current) return;
              onSelectData?.();
            }}
            className="cursor-pointer"
            style={{
              filter: "drop-shadow(0 10px 24px rgba(0, 0, 0, 0.28))",
            }}
          >
            <g clipPath="url(#clip-node-__data__)">
              <rect
                width={layout.sourceNode.width}
                height={layout.sourceNode.height}
                rx={18}
                style={{
                  fill: "color-mix(in srgb, var(--surface-2) 92%, #080d1a)",
                }}
              />
              <rect
                width={layout.sourceNode.width}
                height={54}
                fill="url(#wash-__data__)"
              />
            </g>
            <rect
              width={layout.sourceNode.width}
              height={layout.sourceNode.height}
              rx={18}
              fill="none"
              style={{
                stroke: `color-mix(in srgb, ${COHORT_TINT} 48%, var(--hairline-strong))`,
              }}
              strokeWidth={1.4}
              strokeDasharray="6 4"
            />

            {/* Icon tile */}
            <g transform="translate(14, 13)">
              <rect
                width={26}
                height={26}
                rx={8}
                style={{
                  fill: `color-mix(in srgb, ${COHORT_TINT} 16%, var(--surface))`,
                  stroke: `color-mix(in srgb, ${COHORT_TINT} 42%, transparent)`,
                }}
                strokeWidth={1}
              />
              <LaneGlyph lane="data" color={COHORT_TINT} />
            </g>
            <text
              x={48}
              y={30}
              style={{ fill: COHORT_TINT }}
              fontSize={10}
              fontWeight={700}
              letterSpacing="0.08em"
            >
              {t("dataNode.eyebrow")}
            </text>

            <text
              x={16}
              y={58}
              style={{ fill: "var(--ink)" }}
              fontSize={14.5}
              fontWeight={700}
            >
              {t("dataNode.title")}
            </text>
            <text
              x={16}
              y={76}
              style={{ fill: "var(--ink-2)" }}
              fontSize={11.5}
              fontWeight={500}
            >
              {(dataLabel ?? "").slice(0, 30)}
            </text>

            {/* Bottom pill + Edit Cohort CTA */}
            {dataSub ? (
              <g transform="translate(14, 84)">
                <rect
                  width={Math.min(136, dataSub.length * 6.5 + 16)}
                  height={19}
                  rx={9.5}
                  style={{
                    fill: "color-mix(in srgb, var(--ink) 7%, transparent)",
                  }}
                />
                <text
                  x={9}
                  y={13}
                  style={{ fill: "var(--ink-2)" }}
                  fontSize={10.5}
                  fontWeight={600}
                >
                  {dataSub.slice(0, 22)}
                </text>
              </g>
            ) : null}
            <text
              x={layout.sourceNode.width - 14}
              y={97}
              textAnchor="end"
              style={{ fill: COHORT_TINT }}
              fontSize={10.5}
              fontWeight={600}
            >
              {t("dataNode.editShort")}
            </text>

            {/* Halo Output Socket */}
            <circle
              cx={
                isVert ? layout.sourceNode.width / 2 : layout.sourceNode.width
              }
              cy={
                isVert ? layout.sourceNode.height : layout.sourceNode.height / 2
              }
              r={10}
              style={{ fill: COHORT_TINT }}
              fillOpacity={0.24}
            />
            <circle
              cx={
                isVert ? layout.sourceNode.width / 2 : layout.sourceNode.width
              }
              cy={
                isVert ? layout.sourceNode.height : layout.sourceNode.height / 2
              }
              r={5.2}
              style={{
                fill: COHORT_TINT,
                stroke: "var(--surface)",
              }}
              strokeWidth={2}
            />
          </g>
        )}

        {/* Pipeline Step Cards (freely draggable obsidian-glass nodes) */}
        {positionedNodes.map((n, nodeIdx) => {
          const meta = STEP_META[n.step.kind];
          const tint = CATEGORY_TINT[meta.category];
          const cid = n.step.id.replace(/[^a-zA-Z0-9_-]/g, "_");
          const active = n.step.id === selectedId;
          const isHovered = n.step.id === hoverId;
          const candidate = isCandidate(n.step);
          const target =
            (draggingKind !== null && isHovered && dropOnHovered) || false;
          const badgeText = humanStepBadge(n.step);
          const humanName = t(`stepNames.${n.step.kind}`);
          const laneTitle = t(`categories.${meta.category}`).toUpperCase();
          const outTag =
            n.step.kind === "quality_gate"
              ? t("ports.filtered")
              : portLabel(meta.produces);
          const outColor =
            n.step.kind === "quality_gate" ? tint : PORT_COLORS[meta.produces];
          const inX = isVert ? n.width / 2 : 0;
          const inY = isVert ? 0 : n.height / 2;
          const outX = isVert ? n.width / 2 : n.width;
          const outY = isVert ? n.height : n.height / 2;
          const advisory = foundationModelAdvisory(steps, n.step);
          const sweepCount = Object.keys(n.step.sweep ?? {}).length;
          const isExpanded = Boolean(expandedIds?.has(n.step.id));
          const io = describeStepIo(n.step);
          const sampleLine = activeSample
            ? formatSampleAtStep(activeSample.steps[n.step.id])
            : null;

          return (
            <g
              key={n.step.id}
              data-testid={`node-${n.step.id}`}
              transform={`translate(${n.x},${n.y})`}
              onPointerEnter={() => setHoverId(n.step.id)}
              onPointerLeave={() =>
                setHoverId((prev) => (prev === n.step.id ? null : prev))
              }
              onPointerDown={(ev) => {
                const targetEl = ev.target as Element;
                if (
                  targetEl.getAttribute("data-port") === "out" ||
                  targetEl.closest("[data-action='expand']")
                ) {
                  return;
                }
                ev.stopPropagation();
                wasPannedRef.current = false;
                const shouldPan =
                  navMode === "pan" ||
                  (navMode === "auto" && ev.pointerType === "touch");
                if (shouldPan) {
                  if (ev.pointerType === "touch") {
                    activeTouchesRef.current.set(ev.pointerId, {
                      x: ev.clientX,
                      y: ev.clientY,
                    });
                    if (activeTouchesRef.current.size === 2) {
                      const pts = [...activeTouchesRef.current.values()];
                      const dist = Math.hypot(
                        pts[1]!.x - pts[0]!.x,
                        pts[1]!.y - pts[0]!.y
                      );
                      pinchRef.current = {
                        startDist: Math.max(dist, 12),
                        startZoom: safeZoom,
                        startMidX: (pts[0]!.x + pts[1]!.x) / 2,
                        startMidY: (pts[0]!.y + pts[1]!.y) / 2,
                        origPanX: pan.x,
                        origPanY: pan.y,
                      };
                      setDragNode(null);
                      setDragPan(null);
                      return;
                    }
                  }
                  svgRef.current?.setPointerCapture?.(ev.pointerId);
                  setDragPan({
                    pointerId: ev.pointerId,
                    startClientX: ev.clientX,
                    startClientY: ev.clientY,
                    origX: pan.x,
                    origY: pan.y,
                    tapNodeId: n.step.id,
                  });
                  return;
                }
                const p = toSvg(ev.clientX, ev.clientY);
                const off = offsets[n.step.id] ?? { x: 0, y: 0 };
                svgRef.current?.setPointerCapture?.(ev.pointerId);
                setDragNode({
                  id: n.step.id,
                  startX: p.x,
                  startY: p.y,
                  origDx: off.x,
                  origDy: off.y,
                });
                onSelect(n.step.id);
                setEdgeId(null);
              }}
              className={cn(
                navMode === "pan"
                  ? "cursor-grab active:cursor-grabbing"
                  : "cursor-grab active:cursor-grabbing"
              )}
              style={{
                filter: active
                  ? `drop-shadow(0 14px 30px rgba(0, 0, 0, 0.42)) drop-shadow(0 0 22px color-mix(in srgb, ${tint} 38%, transparent))`
                  : "drop-shadow(0 10px 24px rgba(0, 0, 0, 0.28))",
              }}
            >
              {(candidate || target) && (
                <rect
                  x={-6}
                  y={-6}
                  width={n.width + 12}
                  height={n.height + 12}
                  rx={23}
                  style={{
                    fill: target
                      ? "color-mix(in srgb, var(--trail-b) 15%, transparent)"
                      : "none",
                    stroke: "var(--trail-b)",
                  }}
                  strokeWidth={target ? 2.4 : 1.5}
                  strokeDasharray={target ? undefined : "6 5"}
                />
              )}

              {/* Clipped card interior */}
              <g clipPath={`url(#clip-node-${cid})`}>
                <rect
                  width={n.width}
                  height={n.height}
                  rx={18}
                  style={{
                    fill: active
                      ? `color-mix(in srgb, ${tint} 9%, color-mix(in srgb, var(--surface) 94%, #090e1b))`
                      : "color-mix(in srgb, var(--surface-2) 92%, #080d1a)",
                  }}
                />
                <rect
                  width={n.width}
                  height={54}
                  fill={`url(#wash-node-${cid})`}
                />
              </g>

              {/* Crisp outer frame */}
              <rect
                width={n.width}
                height={n.height}
                rx={18}
                fill="none"
                style={{
                  stroke: active
                    ? tint
                    : isHovered
                      ? `color-mix(in srgb, ${tint} 55%, var(--hairline-strong))`
                      : "var(--hairline-strong)",
                }}
                strokeWidth={active ? 2 : 1.2}
              />

              {/* Top Row: Vector Lane Glyph Tile + Category Eyebrow + Sequence / Sweep Pill */}
              <g transform="translate(14, 13)">
                <rect
                  width={26}
                  height={26}
                  rx={8}
                  style={{
                    fill: `color-mix(in srgb, ${tint} 17%, var(--surface))`,
                    stroke: `color-mix(in srgb, ${tint} 42%, transparent)`,
                  }}
                  strokeWidth={1}
                />
                <LaneGlyph lane={meta.category} color={tint} />
              </g>
              <text
                x={48}
                y={30}
                style={{ fill: tint }}
                fontSize={10}
                fontWeight={700}
                letterSpacing="0.08em"
              >
                {laneTitle}
              </text>

              {sweepCount > 0 ? (
                <g transform={`translate(${n.width - 66}, 16)`}>
                  <rect
                    width={28}
                    height={19}
                    rx={9.5}
                    fill="rgba(167,139,250,0.22)"
                    stroke="#a78bfa"
                    strokeWidth={1}
                  />
                  <text
                    x={14}
                    y={13}
                    fill="#ddd6fe"
                    fontSize={10}
                    fontWeight={700}
                    textAnchor="middle"
                  >
                    {`×${sweepCount}`}
                  </text>
                </g>
              ) : (
                <text
                  x={n.width - 42}
                  y={29}
                  textAnchor="end"
                  style={{ fill: "var(--ink-3)" }}
                  fontSize={10.5}
                  fontWeight={600}
                >
                  {String(nodeIdx + 1).padStart(2, "0")}
                </text>
              )}

              {/* Expand / Collapse Card Button (`▾` / `▴`) */}
              {onToggleExpand && (
                <g
                  data-action="expand"
                  data-testid={`expand-${n.step.id}`}
                  transform={`translate(${n.width - 32}, 15)`}
                  className="cursor-pointer"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    onToggleExpand(n.step.id);
                  }}
                >
                  <rect
                    width={20}
                    height={20}
                    rx={6}
                    style={{
                      fill: "color-mix(in srgb, var(--ink) 8%, transparent)",
                    }}
                  />
                  <text
                    x={10}
                    y={14}
                    textAnchor="middle"
                    style={{ fill: "var(--ink-2)" }}
                    fontSize={11}
                    fontWeight={700}
                  >
                    {isExpanded ? "▴" : "▾"}
                  </text>
                  <title>{t("toolbar.expandCard")}</title>
                </g>
              )}

              {/* Middle Row: Bold Human Step Name */}
              <text
                x={16}
                y={60}
                style={{ fill: "var(--ink)" }}
                fontSize={14.5}
                fontWeight={700}
              >
                {humanName.length > 27
                  ? `${humanName.slice(0, 26)}…`
                  : humanName}
              </text>

              {/* Bottom Row: Scientific Parameter Pill + Output Signal Tag */}
              {badgeText ? (
                <g transform="translate(14, 79)">
                  <rect
                    width={Math.min(156, badgeText.length * 6.1 + 18)}
                    height={20}
                    rx={10}
                    style={{
                      fill: "color-mix(in srgb, var(--ink) 7%, transparent)",
                    }}
                  />
                  <text
                    x={9}
                    y={13.5}
                    style={{ fill: "var(--ink-2)" }}
                    fontSize={10.5}
                    fontWeight={500}
                  >
                    {badgeText.length > 24
                      ? `${badgeText.slice(0, 23)}…`
                      : badgeText}
                  </text>
                </g>
              ) : null}

              <text
                x={
                  n.width -
                  (advisory && advisory.mismatches.length > 0 ? 32 : 15)
                }
                y={93}
                textAnchor="end"
                style={{ fill: outColor }}
                fontSize={10}
                fontWeight={600}
              >
                {outTag}
              </text>

              {advisory && advisory.mismatches.length > 0 && (
                <g transform={`translate(${n.width - 21}, 89)`}>
                  <circle
                    r={7.5}
                    fill="rgba(251,191,36,0.22)"
                    stroke="#fbbf24"
                  />
                  <text
                    y={3.5}
                    fill="#fbbf24"
                    fontSize={10}
                    fontWeight={700}
                    textAnchor="middle"
                  >
                    !
                  </text>
                </g>
              )}

              {/* Expanded Card Breakdown: Exact IN -> OUT Data Payloads + Traced Cohort Sample */}
              {isExpanded && (
                <g transform="translate(14, 108)">
                  <line
                    x1={0}
                    y1={0}
                    x2={n.width - 28}
                    y2={0}
                    style={{ stroke: "var(--hairline-strong)" }}
                    strokeWidth={0.9}
                  />
                  <text
                    x={0}
                    y={18}
                    style={{ fill: "var(--trail-b)" }}
                    fontSize={9.5}
                    fontWeight={700}
                  >
                    {t("cardIo.inLabel")}
                  </text>
                  <text
                    x={28}
                    y={18}
                    style={{ fill: "var(--ink-2)" }}
                    fontSize={10}
                  >
                    {io.inputPayload.slice(0, 38)}
                  </text>

                  <text
                    x={0}
                    y={37}
                    style={{ fill: outColor }}
                    fontSize={9.5}
                    fontWeight={700}
                  >
                    {t("cardIo.outLabel")}
                  </text>
                  <text
                    x={28}
                    y={37}
                    style={{ fill: "var(--ink)" }}
                    fontSize={10}
                    fontWeight={500}
                  >
                    {io.outputPayload.slice(0, 38)}
                  </text>

                  {activeSample && sampleLine ? (
                    <g transform="translate(0, 48)">
                      <rect
                        width={n.width - 28}
                        height={24}
                        rx={7}
                        fill={activeSample.colorHex}
                        fillOpacity={0.14}
                        stroke={activeSample.colorHex}
                        strokeOpacity={0.5}
                        strokeWidth={0.9}
                      />
                      <circle
                        cx={10}
                        cy={12}
                        r={3.5}
                        fill={activeSample.colorHex}
                      />
                      <text
                        x={19}
                        y={15.5}
                        style={{ fill: "var(--ink)" }}
                        fontSize={9.8}
                        fontFamily="monospace"
                        fontWeight={600}
                      >
                        {`${activeSample.id}: ${sampleLine}`.slice(0, 37)}
                      </text>
                    </g>
                  ) : (
                    <text
                      x={0}
                      y={61}
                      style={{ fill: "var(--ink-3)" }}
                      fontSize={9.8}
                    >
                      {io.paramsLine.slice(0, 44)}
                    </text>
                  )}
                </g>
              )}

              {/* Double-Ring Halo Input Socket */}
              {meta.accepts.length > 0 && (
                <g>
                  <circle
                    cx={inX}
                    cy={inY}
                    r={candidate ? 12 : 9.5}
                    style={{ fill: PORT_COLORS[meta.accepts[0]] }}
                    fillOpacity={candidate ? 0.34 : 0.18}
                  />
                  <circle
                    cx={inX}
                    cy={inY}
                    r={5}
                    style={{
                      fill: "var(--surface)",
                      stroke: PORT_COLORS[meta.accepts[0]],
                    }}
                    strokeWidth={2.2}
                  >
                    <title>
                      {t("inPort", { ports: meta.accepts.join(", ") })}
                    </title>
                  </circle>
                </g>
              )}

              {/* Double-Ring Halo Output Socket */}
              <g>
                <circle
                  cx={outX}
                  cy={outY}
                  r={10.5}
                  style={{ fill: PORT_COLORS[meta.produces] }}
                  fillOpacity={active || isHovered ? 0.32 : 0.2}
                  pointerEvents="none"
                />
                <circle
                  data-testid={`port-${n.step.id}`}
                  data-port="out"
                  cx={outX}
                  cy={outY}
                  r={6}
                  style={{
                    fill: PORT_COLORS[meta.produces],
                    stroke: "var(--surface)",
                  }}
                  strokeWidth={2}
                  className="cursor-crosshair"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    svgRef.current?.setPointerCapture?.(e.pointerId);
                    const x1 = outX + n.x;
                    const y1 = outY + n.y;
                    setWire({
                      from: n.step.id,
                      kind: n.step.kind,
                      x1,
                      y1,
                      x: x1,
                      y: y1,
                    });
                  }}
                >
                  <title>{t("outPort", { port: meta.produces })}</title>
                </circle>
              </g>
            </g>
          );
        })}

        {wire && (
          <g pointerEvents="none">
            <path
              d={wirePath(wire.x1, wire.y1, wire.x, wire.y, orientation)}
              fill="none"
              style={{ stroke: PORT_COLORS[STEP_META[wire.kind].produces] }}
              strokeWidth={8}
              strokeOpacity={0.18}
              strokeLinecap="round"
            />
            <path
              d={wirePath(wire.x1, wire.y1, wire.x, wire.y, orientation)}
              fill="none"
              style={{ stroke: PORT_COLORS[STEP_META[wire.kind].produces] }}
              strokeWidth={2.3}
              strokeDasharray="6 4"
              strokeLinecap="round"
            />
          </g>
        )}
      </svg>

      {/* Top-Right Floating Quick-Extend Bar (1-click next step directly on the canvas) */}
      {onAddNext && nextKinds.length > 0 && (
        <div className="pointer-events-none absolute top-3 right-3 flex max-w-[85%] flex-wrap items-center justify-end gap-1.5">
          {nextKinds.slice(0, 3).map((nk) => (
            <button
              key={nk}
              type="button"
              onClick={() => onAddNext(nk)}
              className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-hairline-strong/80 bg-surface/85 px-2.5 py-1 text-[11px] font-medium text-ink shadow-lg backdrop-blur-xl transition-all hover:border-[var(--trail-b)] hover:bg-surface"
            >
              <span
                aria-hidden
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: PORT_COLORS[STEP_META[nk].produces] }}
              />
              {`+ ${t(`stepNames.${nk}`)}`}
            </button>
          ))}
        </div>
      )}

      {/* Floating Bottom-Right Navigation Pad (Arrows + Center + Zoom + Pan/Move Mode) */}
      <div
        data-testid="canvas-nav-dock"
        className="pointer-events-auto absolute right-3 bottom-13 flex flex-col items-end gap-1.5"
      >
        {/* Drag Mode Switcher (especially handy on mobile touchscreens) */}
        <div className="inline-flex items-center rounded-full border border-hairline-strong/80 bg-surface/90 p-0.5 text-[10.5px] shadow-lg backdrop-blur-xl">
          <button
            type="button"
            onClick={() => setNavMode((m) => (m === "pan" ? "auto" : "pan"))}
            aria-pressed={navMode === "pan"}
            title={t("nav.panHint")}
            className={cn(
              "rounded-full px-2.5 py-1 font-medium transition-colors",
              navMode === "pan"
                ? "bg-[var(--trail-b)]/22 text-ink ring-1 ring-[var(--trail-b)]/50"
                : "text-ink-2 hover:text-ink"
            )}
          >
            {t("nav.panMode")}
          </button>
          <button
            type="button"
            onClick={() =>
              setNavMode((m) => (m === "cards" ? "auto" : "cards"))
            }
            aria-pressed={navMode === "cards"}
            title={t("nav.cardsHint")}
            className={cn(
              "rounded-full px-2.5 py-1 font-medium transition-colors",
              navMode === "cards"
                ? "bg-[var(--trail-b)]/22 text-ink ring-1 ring-[var(--trail-b)]/50"
                : "text-ink-2 hover:text-ink"
            )}
          >
            {t("nav.cardsMode")}
          </button>
        </div>

        {/* 3x3 Directional Arrow Pad + Integrated Zoom Row */}
        <div
          role="group"
          aria-label={t("nav.padAria")}
          className="flex flex-col gap-1.5 rounded-2xl border border-hairline-strong/80 bg-surface/90 p-1.5 shadow-lg backdrop-blur-xl"
        >
          <div className="grid grid-cols-3 gap-1">
            <span />
            <button
              type="button"
              aria-label={t("nav.up")}
              title={t("nav.up")}
              onClick={() => panBy(0, panStep)}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-2/85 text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink active:scale-95"
            >
              <svg
                aria-hidden="true"
                width={13}
                height={13}
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M8 12.5V3.5M4.5 7L8 3.5L11.5 7" />
              </svg>
            </button>
            <span />
            <button
              type="button"
              aria-label={t("nav.left")}
              title={t("nav.left")}
              onClick={() => panBy(panStep, 0)}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-2/85 text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink active:scale-95"
            >
              <svg
                aria-hidden="true"
                width={13}
                height={13}
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12.5 8H3.5M7 4.5L3.5 8L7 11.5" />
              </svg>
            </button>
            <button
              type="button"
              aria-label={t("nav.center")}
              title={t("nav.center")}
              onClick={resetAllView}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-2/85 text-[var(--trail-b)] transition-colors hover:bg-surface-3 hover:text-ink active:scale-95"
            >
              <svg
                aria-hidden="true"
                width={13}
                height={13}
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.7}
              >
                <circle cx={8} cy={8} r={4.5} />
                <circle cx={8} cy={8} r={1.5} fill="currentColor" />
              </svg>
            </button>
            <button
              type="button"
              aria-label={t("nav.right")}
              title={t("nav.right")}
              onClick={() => panBy(-panStep, 0)}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-2/85 text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink active:scale-95"
            >
              <svg
                aria-hidden="true"
                width={13}
                height={13}
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3.5 8H12.5M9 4.5L12.5 8L9 11.5" />
              </svg>
            </button>
            <span />
            <button
              type="button"
              aria-label={t("nav.down")}
              title={t("nav.down")}
              onClick={() => panBy(0, -panStep)}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-2/85 text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink active:scale-95"
            >
              <svg
                aria-hidden="true"
                width={13}
                height={13}
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M8 3.5V12.5M4.5 9L8 12.5L11.5 9" />
              </svg>
            </button>
            <span />
          </div>

          {(onZoomOut || onZoomIn) && (
            <div className="grid grid-cols-3 gap-1 border-t border-hairline/70 pt-1">
              <button
                type="button"
                data-testid="dock-zoom-out"
                aria-label={t("toolbar.zoomOutAria")}
                title={t("toolbar.zoomOutAria")}
                onClick={onZoomOut}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-2/85 text-[14px] font-semibold text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink active:scale-95"
              >
                {t("toolbar.zoomOut")}
              </button>
              <button
                type="button"
                data-testid="dock-zoom-reset"
                title={t("toolbar.zoomReset")}
                onClick={onZoomReset}
                className="flex h-7 w-7 items-center justify-center rounded-lg font-mono text-[9.5px] font-semibold tabular-nums text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink"
              >
                {`${Math.round(safeZoom * 100)}%`}
              </button>
              <button
                type="button"
                data-testid="dock-zoom-in"
                aria-label={t("toolbar.zoomInAria")}
                title={t("toolbar.zoomInAria")}
                onClick={onZoomIn}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-2/85 text-[14px] font-semibold text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink active:scale-95"
              >
                {t("toolbar.zoomIn")}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Bar: Live Pipeline Story Breadcrumbs (left) + Floating Zoom/Layout Glass HUD (right) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline/60 bg-surface/60 px-3.5 py-2 backdrop-blur-xl">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-[11.5px]">
          <button
            type="button"
            onClick={onSelectData}
            className="shrink-0 rounded-full px-2 py-0.5 font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            {t("dataNode.eyebrow")}
          </button>
          {steps.map((s) => {
            const isSel = s.id === selectedId;
            const tint = CATEGORY_TINT[STEP_META[s.kind].category];
            return (
              <span
                key={s.id}
                className="inline-flex shrink-0 items-center gap-1"
              >
                <span aria-hidden className="text-ink-3">
                  →
                </span>
                <button
                  type="button"
                  onClick={() => onSelect(s.id)}
                  className={cn(
                    "rounded-full px-2.5 py-0.5 font-medium transition-all",
                    isSel
                      ? "bg-surface-3 text-ink ring-1"
                      : "text-ink-2 hover:bg-surface-2 hover:text-ink"
                  )}
                  style={isSel ? { borderColor: tint } : undefined}
                >
                  {t(`stepNames.${s.kind}`)}
                </button>
              </span>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onToggleExpandAll && steps.length > 0 && (
            <button
              type="button"
              onClick={onToggleExpandAll}
              className="rounded-full border border-hairline bg-surface/90 px-2.5 py-0.5 text-[11px] font-medium text-ink-2 transition-colors hover:border-[var(--trail-b)] hover:text-ink"
            >
              {allExpanded ? t("toolbar.collapseAll") : t("toolbar.expandAll")}
            </button>
          )}
          {onToggleOrientation && (
            <button
              type="button"
              onClick={() => {
                setOffsets({});
                setPan({ x: 0, y: 0 });
                onToggleOrientation();
              }}
              className="rounded-full border border-hairline bg-surface/90 px-2.5 py-0.5 text-[11px] font-medium text-ink-2 transition-colors hover:border-[var(--trail-b)] hover:text-ink"
            >
              {isVert ? t("toolbar.horizontal") : t("toolbar.vertical")}
            </button>
          )}
          {hasCustomView && (
            <button
              type="button"
              onClick={resetAllView}
              className="rounded-full border border-hairline bg-surface/90 px-2.5 py-0.5 text-[11px] font-medium text-ink-2 transition-colors hover:border-[var(--trail-b)] hover:text-ink"
            >
              {t("toolbar.resetLayout")}
            </button>
          )}
          {(onZoomOut || onZoomIn) && (
            <div className="inline-flex items-center rounded-full border border-hairline-strong/80 bg-surface/95 px-1 shadow-xs">
              <button
                type="button"
                aria-label={t("toolbar.zoomOutAria")}
                title={t("toolbar.zoomOutAria")}
                onClick={onZoomOut}
                className="flex h-6 w-6 items-center justify-center rounded-full text-[14px] font-semibold text-ink-2 hover:bg-surface-2 hover:text-ink"
              >
                {t("toolbar.zoomOut")}
              </button>
              <button
                type="button"
                title={t("toolbar.zoomReset")}
                onClick={onZoomReset}
                className="px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-ink-2 hover:text-ink"
              >
                {`${Math.round(safeZoom * 100)}%`}
              </button>
              <button
                type="button"
                aria-label={t("toolbar.zoomInAria")}
                title={t("toolbar.zoomInAria")}
                onClick={onZoomIn}
                className="flex h-6 w-6 items-center justify-center rounded-full text-[14px] font-semibold text-ink-2 hover:bg-surface-2 hover:text-ink"
              >
                {t("toolbar.zoomIn")}
              </button>
            </div>
          )}
        </div>
      </div>

      {steps.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[13px] text-ink-2">
          {t("dropEmpty")}
        </div>
      )}
      {draggingKind && (
        <div className="pointer-events-none absolute top-3 left-3 rounded-full border border-[var(--trail-b)]/50 bg-surface/95 px-3 py-1 text-[12px] font-medium text-ink shadow-lg backdrop-blur-md">
          {dropOnHovered && hovered
            ? t("dropOnNode", {
                kind: t(`stepNames.${draggingKind}`),
                id: hovered.id,
              })
            : t("dropHere", { kind: t(`stepNames.${draggingKind}`) })}
        </div>
      )}
    </div>
  );
}
