"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import {
  PORT_COLORS,
  STEP_META,
  canConnectKinds,
  connectStepsInDag,
  disconnectStepsInDag,
  foundationModelAdvisory,
  nodeAt,
  removeStepFromDag,
  stepSummary,
  wirePath,
  type DagLayout,
  type Step,
  type StepCategory,
  type StepKind,
} from "./lib/dag";

/** MIME type carried by palette step drag-and-drop gestures. */
export const STEP_DRAG_TYPE = "application/x-lumentis-step";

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

/**
 * Interactive topological pipeline canvas with a visible Data Source root card (`__data__`),
 * smooth zoom scaling, human-titled node cards, typed coloured ports, drag-to-wire gestures,
 * and non-blocking foundation-model advisory badges.
 */
export function PipelineCanvas({
  steps,
  layout,
  selectedId,
  draggingKind,
  zoom = 1,
  dataLabel,
  dataSub,
  onSelectData,
  onSelect,
  onSteps,
  onDropKind,
}: {
  steps: readonly Step[];
  layout: DagLayout;
  selectedId: string | null;
  draggingKind: StepKind | null;
  zoom?: number;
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

  function isCandidate(step: Step): boolean {
    if (wire)
      return step.id !== wire.from && canConnectKinds(wire.kind, step.kind);
    if (draggingKind) return canConnectKinds(step.kind, draggingKind);
    return false;
  }

  const edge = layout.edges.find((e) => e.id === edgeId);
  const scaledWidth = Math.round(Math.max(layout.width, 680) * zoom);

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
        "relative mt-3 overflow-auto rounded-2xl border bg-surface bg-[radial-gradient(circle,var(--hairline-strong)_1px,transparent_1px)] [background-size:22px_22px] shadow-inner outline-none focus-visible:ring-2 focus-visible:ring-ink/40 " +
        (over ? "border-[var(--trail-b)]" : "border-hairline")
      }
    >
      <svg
        ref={svgRef}
        role="img"
        aria-label={t("graphLabel")}
        width={scaledWidth}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        style={{
          minWidth: "100%",
          height: "auto",
          minHeight: Math.round(Math.min(layout.height, 440) * zoom),
          display: "block",
        }}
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
        {/* Data Source -> Root Step wires */}
        {(layout.sourceEdges ?? []).map((se) => (
          <path
            key={se.id}
            d={se.pathD}
            fill="none"
            style={{ stroke: se.color }}
            strokeWidth={1.8}
            strokeDasharray="5 4"
            strokeOpacity={0.65}
          />
        ))}

        {/* Pipeline step-to-step wires */}
        {layout.edges.map((e) => (
          <g key={e.id}>
            <path
              d={e.pathD}
              fill="none"
              style={{ stroke: e.color }}
              strokeWidth={e.id === edgeId ? 3.6 : 2.2}
              strokeOpacity={e.id === edgeId ? 1 : 0.85}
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

        {/* Visible Data Source Root Card (Column 0) */}
        {layout.sourceNode && (
          <g
            data-testid="node-__data__"
            transform={`translate(${layout.sourceNode.x},${layout.sourceNode.y})`}
            onClick={onSelectData}
            className="cursor-pointer"
          >
            <rect
              width={layout.sourceNode.width}
              height={layout.sourceNode.height}
              rx={14}
              style={{
                fill: "color-mix(in srgb, var(--trail-a) 8%, var(--surface-2))",
                stroke: "var(--hairline-strong)",
              }}
              strokeWidth={1.4}
              strokeDasharray="6 3"
            />
            <rect
              width={layout.sourceNode.width}
              height={3.5}
              rx={1.5}
              style={{ fill: "var(--trail-a)" }}
            />
            <text
              x={16}
              y={26}
              style={{ fill: "var(--ink)" }}
              fontSize={13}
              fontWeight={700}
            >
              {t("dataNode.title")}
            </text>
            <text
              x={16}
              y={47}
              style={{ fill: "var(--ink-2)" }}
              fontSize={11.5}
              fontWeight={500}
            >
              {(dataLabel ?? "").slice(0, 26)}
            </text>
            {dataSub && (
              <text
                x={16}
                y={66}
                style={{ fill: "var(--ink-3)" }}
                fontSize={11}
              >
                {dataSub.slice(0, 28)}
              </text>
            )}
            <text
              x={16}
              y={89}
              style={{ fill: "var(--trail-a)" }}
              fontSize={10.5}
              fontWeight={600}
            >
              {t("dataNode.editCohort")}
            </text>
            <circle
              cx={layout.sourceNode.width}
              cy={layout.sourceNode.height / 2}
              r={6}
              style={{
                fill: "var(--trail-a)",
                stroke: "var(--surface)",
              }}
              strokeWidth={2}
            />
          </g>
        )}

        {/* Pipeline Step Cards */}
        {layout.nodes.map((n) => {
          const meta = STEP_META[n.step.kind];
          const tint = CATEGORY_TINT[meta.category];
          const active = n.step.id === selectedId;
          const candidate = isCandidate(n.step);
          const target =
            (draggingKind !== null && n.step.id === hoverId && dropOnHovered) ||
            false;
          const summary = stepSummary(n.step);
          const humanName = t(`stepNames.${n.step.kind}`);
          const advisory = foundationModelAdvisory(steps, n.step);
          const sweepCount = Object.keys(n.step.sweep ?? {}).length;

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
                      ? "color-mix(in srgb, var(--trail-b) 14%, transparent)"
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
                    ? `color-mix(in srgb, ${tint} 12%, var(--surface))`
                    : "var(--surface-2)",
                  stroke: active ? tint : "var(--hairline-strong)",
                  filter: active
                    ? `drop-shadow(0 4px 14px color-mix(in srgb, ${tint} 38%, transparent))`
                    : undefined,
                }}
                strokeWidth={active ? 2.4 : 1.2}
              />
              <rect
                width={n.width}
                height={3.5}
                rx={1.5}
                style={{ fill: tint }}
              />
              <text
                x={16}
                y={25}
                style={{ fill: "var(--ink)" }}
                fontSize={13.5}
                fontWeight={700}
              >
                {humanName.length > 22
                  ? `${humanName.slice(0, 21)}…`
                  : humanName}
              </text>
              <text
                x={16}
                y={43}
                style={{ fill: "var(--ink-3)" }}
                fontSize={11}
                fontFamily="monospace"
              >
                {`${n.step.id} · ${n.step.kind}`.slice(0, 28)}
              </text>
              {summary && (
                <text
                  x={16}
                  y={64}
                  style={{ fill: "var(--ink-2)" }}
                  fontSize={11}
                  fontFamily="monospace"
                >
                  {summary.length > 27 ? `${summary.slice(0, 26)}…` : summary}
                </text>
              )}
              <text
                x={16}
                y={89}
                style={{ fill: PORT_COLORS[meta.produces] }}
                fontSize={10.5}
                fontWeight={600}
              >
                {t("produces", { port: meta.produces })}
              </text>

              {sweepCount > 0 && (
                <g transform={`translate(${n.width - 34}, 14)`}>
                  <rect
                    width={22}
                    height={16}
                    rx={8}
                    fill="rgba(167,139,250,0.22)"
                    stroke="#a78bfa"
                    strokeWidth={1}
                  />
                  <text
                    x={11}
                    y={11.5}
                    fill="#c4b5fd"
                    fontSize={9.5}
                    fontWeight={700}
                    textAnchor="middle"
                  >
                    {`×${sweepCount}`}
                  </text>
                </g>
              )}

              {advisory && advisory.mismatches.length > 0 && (
                <g transform={`translate(${n.width - 24}, 80)`}>
                  <circle
                    r={7.5}
                    fill="rgba(251,191,36,0.2)"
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
            strokeWidth={2.2}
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
        <div className="pointer-events-none absolute top-2.5 left-3 rounded-lg border border-hairline bg-surface/95 px-2.5 py-1 text-[12px] font-medium text-ink shadow-md">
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
