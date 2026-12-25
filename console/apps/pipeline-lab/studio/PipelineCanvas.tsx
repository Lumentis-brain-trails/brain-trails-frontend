"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import {
  PORT_COLORS,
  STEP_META,
  canConnectKinds,
  connectStepsInDag,
  disconnectStepsInDag,
  nodeAt,
  removeStepFromDag,
  stepSummary,
  wirePath,
  type DagLayout,
  type Step,
  type StepCategory,
  type StepKind,
} from "./lib/dag";

/** The data type a palette drag carries, so other drags (files, text) are ignored. */
export const STEP_DRAG_TYPE = "application/x-lumentis-step";

/** Each lane's colour: the Lumentis trail, amber where the data comes in to pink at the
 * tests (lumentis.ca), deepened in the light theme by the console's own tokens. */
export const CATEGORY_TINT: Record<StepCategory, string> = {
  clean: "var(--trail-a)",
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

/**
 * The pipeline drawn as a graph you build by hand. A step dragged from the palette is
 * dropped onto the canvas (onto a node: it reads from that node when its output fits);
 * a wire is drawn by dragging from a node's output port onto the step that should read
 * it (only where the types fit, which are outlined while dragging); a wire is clicked to
 * select it and removed with its x or the Delete key, which also removes the selected
 * step. Nodes stay laid out by `layoutDag`, so the stored experiment holds no positions.
 */
export function PipelineCanvas({
  steps,
  layout,
  selectedId,
  draggingKind,
  onSelect,
  onSteps,
  onDropKind,
}: {
  steps: readonly Step[];
  layout: DagLayout;
  selectedId: string | null;
  /** The palette's step being dragged, if any (`dataTransfer` cannot be read on dragover). */
  draggingKind: StepKind | null;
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

  function toSvg(clientX: number, clientY: number): { x: number; y: number } {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return { x: clientX, y: clientY };
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }

  const hovered = hoverId ? steps.find((s) => s.id === hoverId) : undefined;
  const dropOnHovered =
    draggingKind !== null &&
    hovered !== undefined &&
    canConnectKinds(hovered.kind, draggingKind);

  /** Whether node `step` is a place the current drag may end (outlined dashed). */
  function isCandidate(step: Step): boolean {
    if (wire)
      return step.id !== wire.from && canConnectKinds(wire.kind, step.kind);
    if (draggingKind) return canConnectKinds(step.kind, draggingKind);
    return false;
  }

  const edge = layout.edges.find((e) => e.id === edgeId);

  return (
    <div
      data-testid="pipeline-canvas"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key !== "Delete" && e.key !== "Backspace") return;
        if (e.target !== e.currentTarget) return;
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
        setHoverId(nodeAt(layout, p.x, p.y)?.step.id ?? null);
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
        onDropKind(kind, nodeAt(layout, p.x, p.y)?.step.id);
      }}
      className={
        "relative mt-4 overflow-auto rounded-xl border bg-surface-2 bg-[radial-gradient(circle,var(--hairline-strong)_1px,transparent_1px)] [background-size:20px_20px] outline-none focus-visible:ring-2 focus-visible:ring-ink/40 " +
        (over ? "border-ink/40" : "border-hairline")
      }
    >
      <svg
        ref={svgRef}
        role="img"
        aria-label={t("graphLabel")}
        width="100%"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        style={{ minWidth: Math.min(layout.width, 720), display: "block" }}
        onPointerMove={(e) => {
          if (!wire) return;
          const p = toSvg(e.clientX, e.clientY);
          setWire({ ...wire, x: p.x, y: p.y });
        }}
        onPointerUp={(e) => {
          if (!wire) return;
          const p = toSvg(e.clientX, e.clientY);
          const target = nodeAt(layout, p.x, p.y);
          if (target && target.step.id !== wire.from) {
            onSteps(connectStepsInDag(steps, wire.from, target.step.id));
            onSelect(target.step.id);
          }
          setWire(null);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setEdgeId(null);
          }
        }}
      >
        {layout.edges.map((e) => (
          <g key={e.id}>
            <path
              d={e.pathD}
              fill="none"
              style={{ stroke: e.color }}
              strokeWidth={e.id === edgeId ? 3.5 : 2}
              strokeOpacity={e.id === edgeId ? 1 : 0.8}
            />
            <path
              data-testid={`edge-${e.id}`}
              d={e.pathD}
              fill="none"
              stroke="transparent"
              strokeWidth={14}
              className="cursor-pointer"
              onClick={(ev) => {
                ev.stopPropagation();
                setEdgeId(e.id === edgeId ? null : e.id);
              }}
            >
              <title>{t("wireTitle", { from: e.fromId, to: e.toId })}</title>
            </path>
          </g>
        ))}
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
              r={10}
              style={{ fill: "var(--surface)" }}
              stroke="#f87171"
              strokeWidth={1.5}
            />
            <path
              d="M -4 -4 L 4 4 M 4 -4 L -4 4"
              stroke="#f87171"
              strokeWidth={1.8}
            />
            <title>{t("wireRemove")}</title>
          </g>
        )}
        {layout.nodes.map((n) => {
          const meta = STEP_META[n.step.kind];
          const tint = CATEGORY_TINT[meta.category];
          const active = n.step.id === selectedId;
          const candidate = isCandidate(n.step);
          const target =
            (draggingKind !== null && n.step.id === hoverId && dropOnHovered) ||
            false;
          const summary = stepSummary(n.step);
          return (
            <g
              key={n.step.id}
              data-testid={`node-${n.step.id}`}
              transform={`translate(${n.x},${n.y})`}
              onClick={() => {
                onSelect(n.step.id);
                setEdgeId(null);
              }}
              className="cursor-pointer"
            >
              {(candidate || target) && (
                <rect
                  x={-5}
                  y={-5}
                  width={n.width + 10}
                  height={n.height + 10}
                  rx={18}
                  style={{
                    fill: target
                      ? "color-mix(in srgb, var(--trail-b) 12%, transparent)"
                      : "none",
                    stroke: "var(--trail-b)",
                  }}
                  strokeWidth={target ? 2.5 : 1.5}
                  strokeDasharray={target ? undefined : "6 5"}
                />
              )}
              <rect
                width={n.width}
                height={n.height}
                rx={14}
                style={{
                  fill: active
                    ? `color-mix(in srgb, ${tint} 10%, var(--surface))`
                    : "var(--surface)",
                  stroke: active ? tint : "var(--hairline-strong)",
                  filter: active
                    ? `drop-shadow(0 0 10px color-mix(in srgb, ${tint} 45%, transparent))`
                    : undefined,
                }}
                strokeWidth={active ? 2.5 : 1.2}
              />
              <rect
                width={n.width}
                height={3}
                rx={1.5}
                style={{ fill: tint }}
              />
              <text
                x={18}
                y={26}
                style={{ fill: "var(--ink)" }}
                fontSize={14}
                fontWeight={600}
              >
                {n.step.id}
              </text>
              <text
                x={18}
                y={46}
                style={{ fill: "var(--ink-3)" }}
                fontSize={12}
                fontFamily="monospace"
              >
                {n.step.kind}
              </text>
              {summary && (
                <text
                  x={18}
                  y={66}
                  style={{ fill: "var(--ink-2)" }}
                  fontSize={11}
                  fontFamily="monospace"
                >
                  {summary.length > 27 ? `${summary.slice(0, 26)}…` : summary}
                </text>
              )}
              <text x={18} y={90} style={{ fill: tint }} fontSize={11}>
                {t("produces", { port: meta.produces })}
              </text>
              {meta.accepts.length > 0 && (
                <circle
                  cx={0}
                  cy={n.height / 2}
                  r={6}
                  style={{
                    fill: "var(--surface)",
                    stroke: PORT_COLORS[meta.accepts[0]],
                  }}
                  strokeWidth={2}
                >
                  <title>
                    {t("inPort", { ports: meta.accepts.join(", ") })}
                  </title>
                </circle>
              )}
              <circle
                data-testid={`port-${n.step.id}`}
                cx={n.width}
                cy={n.height / 2}
                r={7}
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
                  const x1 = n.x + n.width;
                  const y1 = n.y + n.height / 2;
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
          );
        })}
        {wire && (
          <path
            d={wirePath(wire.x1, wire.y1, wire.x, wire.y)}
            fill="none"
            style={{ stroke: PORT_COLORS[STEP_META[wire.kind].produces] }}
            strokeWidth={2}
            strokeDasharray="6 4"
            pointerEvents="none"
          />
        )}
      </svg>
      {steps.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[13px] text-ink-2">
          {t("dropEmpty")}
        </div>
      )}
      {draggingKind && (
        <div className="pointer-events-none absolute top-2 left-3 rounded-md bg-surface/95 shadow-sm px-2 py-1 text-[12px] text-ink">
          {dropOnHovered && hovered
            ? t("dropOnNode", { kind: draggingKind, id: hovered.id })
            : t("dropHere", { kind: draggingKind })}
        </div>
      )}
    </div>
  );
}
