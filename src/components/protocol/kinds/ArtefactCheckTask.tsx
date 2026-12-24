"use client";

/**
 * Interactive artefact and baseline calibration block (`artefact-check`).
 *
 * Lets the participant freely trigger any of eight calibration items in any order:
 * - two 1-minute reference spans (`eyes_closed`, `eyes_open`), bracketed by
 *   `artefact_span_start` and `artefact_span_end` markers and closed with a tone;
 * - six countdown-cued artefact movements (`blink`, `eye_movement_lr`, `jaw_clench`,
 *   `nod_head`, `turn_head`, `adjust_headband`), where clicking starts a visible
 *   countdown and `artefact_mark` is stamped at the exact end of the countdown when
 *   the participant performs the action.
 *
 * When a headband (or simulator) streams `ctx.signal`, a live 4-channel oscilloscope
 * (`ArtefactLiveMonitor`) draws the raw vs `[1, 45) Hz` band-limited EEG traces alongside
 * live artefact classification and how Brain Trails' preprocessing handles each error.
 */

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui";
import {
  ARTEFACT_ACTIONS,
  type ArtefactActionId,
  type ArtefactSequenceRow,
  artefactFilename,
  buildArtefactRow,
  downloadTextFile,
  formatArtefactCsv,
  formatArtefactJson,
  hostMsToIso,
} from "@/lib/protocol/artefactCheck";
import {
  LiveArtefactBuffer,
  type LiveClassification,
} from "@/lib/protocol/artefactMonitor";
import {
  type ArtefactCheckConfig,
  artefactCheckConfigSchema,
} from "@/lib/protocol/blocks";
import { UI_UNCERTAINTY_MS, timingMeta } from "@/lib/protocol/marker";
import type { TaskContext, TaskKind } from "@/lib/protocol/types";
import { ArtefactLiveMonitor } from "./ArtefactLiveMonitor";
import { FixationCross, playTone, useFinish, useLatest } from "./shared";

const NOW_HOLD_MS = 1100;
const POST_MARK_CAPTURE_MS = 850;

type ActiveState =
  | {
      kind: "span";
      action: "eyes_closed" | "eyes_open";
      spanId: number;
      startedHostMs: number;
      endsHostMs: number;
      remainingMs: number;
    }
  | {
      kind: "countdown";
      action: ArtefactActionId;
      startedHostMs: number;
      targetHostMs: number;
      remainingMs: number;
    }
  | {
      kind: "now";
      action: ArtefactActionId;
      stampedMs: number;
      clock: "eeg" | "run";
    };

function ArtefactCheckRenderer(ctx: TaskContext<ArtefactCheckConfig>) {
  const t = useTranslations("kinds.artefactCheck");
  const tKinds = useTranslations("kinds");
  const { countdown_s, eye_span_s, end_tone } = ctx.config;
  const finish = useFinish(ctx, "artefact-check");
  const emitRef = useLatest(ctx.emit);

  const mountedHostMsRef = useRef<number>(0);
  useEffect(() => {
    mountedHostMsRef.current = performance.now();
  }, []);

  // Live EEG + gyroscope buffer & 200 ms rolling preprocessing classification
  const monitorBufRef = useRef<LiveArtefactBuffer>(new LiveArtefactBuffer());
  const [classification, setClassification] =
    useState<LiveClassification | null>(null);
  const postMarkTimersRef = useRef<number[]>([]);

  useEffect(() => {
    const sig = ctx.signal;
    if (!sig) return;
    const unsubEeg = sig.subscribe((packet) => {
      monitorBufRef.current.pushEeg(packet);
    });
    const unsubMotion = ctx.motion?.subscribe((sample) => {
      monitorBufRef.current.pushMotion(sample);
    });
    const poll = window.setInterval(() => {
      if (monitorBufRef.current.sampleCount >= 64) {
        setClassification(monitorBufRef.current.classifyLatest());
      }
    }, 200);
    return () => {
      unsubEeg();
      unsubMotion?.();
      window.clearInterval(poll);
    };
  }, [ctx.motion, ctx.signal]);

  useEffect(() => {
    const timers = postMarkTimersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, []);

  const [rows, setRows] = useState<ArtefactSequenceRow[]>([]);
  const rowsRef = useRef<ArtefactSequenceRow[]>([]);
  const spanCounterRef = useRef(0);
  const [active, setActive] = useState<ActiveState | null>(null);
  const activeRef = useRef<ActiveState | null>(null);

  const setActiveSync = useCallback((next: ActiveState | null) => {
    activeRef.current = next;
    setActive(next);
  }, []);

  const appendRow = useCallback((row: ArtefactSequenceRow) => {
    const next = [...rowsRef.current, row];
    rowsRef.current = next;
    setRows(next);
    return next;
  }, []);

  const updateRowLiveFlags = useCallback(
    (rowIndex: number, flags: readonly string[]) => {
      const next = rowsRef.current.map((r) =>
        r.index === rowIndex
          ? {
              ...r,
              live_flags: Array.from(new Set([...r.live_flags, ...flags])),
            }
          : r
      );
      rowsRef.current = next;
      setRows(next);
    },
    []
  );

  const currentLiveFlags = useCallback((): string[] => {
    if (!ctx.signal || monitorBufRef.current.sampleCount < 64) return [];
    return monitorBufRef.current.classifyLatest().flags;
  }, [ctx.signal]);

  const closeActiveSpan = useCallback(
    (
      spanState: Extract<ActiveState, { kind: "span" }>,
      early: boolean,
      playEndTone: boolean
    ): ArtefactSequenceRow[] => {
      const now = performance.now();
      const durationMs = Math.max(0, now - spanState.startedHostMs);
      const wallIso = hostMsToIso(now);
      const flags = currentLiveFlags();
      monitorBufRef.current.addTick({
        hostMs: now,
        label: `STOP ${spanState.action}`,
        edge: "stop",
      });
      const marker = emitRef.current(
        {
          label: "artefact_span_end",
          kind: "stimulus",
          meta: {
            action: spanState.action,
            edge: "stop",
            span_id: spanState.spanId,
            duration_ms: Math.round(durationMs * 100) / 100,
            early,
            live_flags: flags,
            wall_clock_iso: wallIso,
            ...timingMeta("ui", UI_UNCERTAINTY_MS),
          },
        },
        now
      );
      const next = appendRow(
        buildArtefactRow({
          index: rowsRef.current.length + 1,
          action: spanState.action,
          event: "stop",
          hostMs: now,
          mountedHostMs: mountedHostMsRef.current,
          marker,
          durationMs,
          early,
          spanId: spanState.spanId,
          liveFlags: flags,
          wallClockIso: wallIso,
        })
      );
      setActiveSync(null);
      if (playEndTone && end_tone) {
        void playTone().then((onset) => {
          if (onset) {
            emitRef.current(
              {
                label: "artefact_end_tone",
                kind: "stimulus",
                meta: {
                  action: spanState.action,
                  span_id: spanState.spanId,
                  ...timingMeta("webaudio", onset.uncertaintyMs),
                },
              },
              onset.hostMs
            );
          }
        });
      }
      return next;
    },
    [appendRow, currentLiveFlags, emitRef, end_tone, setActiveSync]
  );

  const startAction = useCallback(
    (action: ArtefactActionId) => {
      if (activeRef.current !== null) return;
      const now = performance.now();
      if (action === "eyes_closed" || action === "eyes_open") {
        const spanId = ++spanCounterRef.current;
        const durationMs = eye_span_s * 1000;
        const wallIso = hostMsToIso(now);
        const flags = currentLiveFlags();
        monitorBufRef.current.addTick({
          hostMs: now,
          label: `START ${action}`,
          edge: "start",
        });
        const marker = emitRef.current(
          {
            label: "artefact_span_start",
            kind: "stimulus",
            meta: {
              action,
              edge: "start",
              span_id: spanId,
              planned_duration_ms: durationMs,
              live_flags: flags,
              wall_clock_iso: wallIso,
              ...timingMeta("ui", UI_UNCERTAINTY_MS),
            },
          },
          now
        );
        appendRow(
          buildArtefactRow({
            index: rowsRef.current.length + 1,
            action,
            event: "start",
            hostMs: now,
            mountedHostMs: mountedHostMsRef.current,
            marker,
            spanId,
            liveFlags: flags,
            wallClockIso: wallIso,
          })
        );
        setActiveSync({
          kind: "span",
          action,
          spanId,
          startedHostMs: now,
          endsHostMs: now + durationMs,
          remainingMs: durationMs,
        });
        return;
      }

      const countdownMs = countdown_s * 1000;
      emitRef.current(
        {
          label: "artefact_countdown_start",
          kind: "instruction",
          meta: {
            action,
            countdown_ms: countdownMs,
          },
        },
        now
      );
      setActiveSync({
        kind: "countdown",
        action,
        startedHostMs: now,
        targetHostMs: now + countdownMs,
        remainingMs: countdownMs,
      });
    },
    [
      appendRow,
      countdown_s,
      currentLiveFlags,
      emitRef,
      eye_span_s,
      setActiveSync,
    ]
  );

  const activeKind = active?.kind;
  const activeStartedMs =
    active && "startedHostMs" in active ? active.startedHostMs : 0;

  // Drive the active countdown or 1-minute span to its exact completion timestamp.
  useEffect(() => {
    if (!active) return;
    if (active.kind === "now") {
      const clearTimer = window.setTimeout(() => {
        if (activeRef.current?.kind === "now") setActiveSync(null);
      }, NOW_HOLD_MS);
      return () => window.clearTimeout(clearTimer);
    }

    const deadline =
      active.kind === "span" ? active.endsHostMs : active.targetHostMs;
    const waitMs = Math.max(0, deadline - performance.now());

    const tickInterval = window.setInterval(() => {
      const current = activeRef.current;
      if (!current || current.kind === "now") return;
      const left = Math.max(0, deadline - performance.now());
      setActive((prev) =>
        prev && prev.kind === current.kind
          ? { ...prev, remainingMs: left }
          : prev
      );
    }, 100);

    const doneTimer = window.setTimeout(() => {
      window.clearInterval(tickInterval);
      const current = activeRef.current;
      if (!current || current.kind === "now") return;
      if (current.kind === "span") {
        closeActiveSpan(current, false, true);
        return;
      }
      // Exact end of countdown: stamp tracker marker right when NOW appears.
      const stampHostMs = performance.now();
      const wallIso = hostMsToIso(stampHostMs);
      const initialFlags = currentLiveFlags();
      monitorBufRef.current.addTick({
        hostMs: stampHostMs,
        label: `MARK ${current.action}`,
        edge: "mark",
      });
      const marker = emitRef.current(
        {
          label: "artefact_mark",
          kind: "stimulus",
          meta: {
            action: current.action,
            edge: "mark",
            countdown_ms: countdown_s * 1000,
            live_flags: initialFlags,
            wall_clock_iso: wallIso,
            ...timingMeta("ui", UI_UNCERTAINTY_MS),
          },
        },
        stampHostMs
      );
      const rowIndex = rowsRef.current.length + 1;
      const row = buildArtefactRow({
        index: rowIndex,
        action: current.action,
        event: "mark",
        hostMs: stampHostMs,
        mountedHostMs: mountedHostMsRef.current,
        marker,
        liveFlags: initialFlags,
        wallClockIso: wallIso,
      });
      appendRow(row);
      // Sample the detector again 850 ms after NOW so the action performed on cue is captured!
      if (ctx.signal) {
        const followId = window.setTimeout(() => {
          const postFlags = currentLiveFlags();
          if (postFlags.length > 0) updateRowLiveFlags(rowIndex, postFlags);
        }, POST_MARK_CAPTURE_MS);
        postMarkTimersRef.current.push(followId);
      }
      setActiveSync({
        kind: "now",
        action: current.action,
        stampedMs: row.t_ms,
        clock: row.clock,
      });
    }, waitMs);

    return () => {
      window.clearInterval(tickInterval);
      window.clearTimeout(doneTimer);
    };
    // Keyed on active phase & start timestamp so visual remainingMs ticks never reset timers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKind, activeStartedMs]);

  // Hands-free digit shortcuts 1..8 while idle so mouse movement doesn't contaminate EEG.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      if (activeRef.current !== null) return;
      const spec = ARTEFACT_ACTIONS.find((a) => a.shortcut === event.key);
      if (!spec) return;
      event.preventDefault();
      startAction(spec.id);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [startAction]);

  const counts = useMemo(() => {
    const tally: Record<string, number> = {};
    for (const row of rows) {
      if (row.event === "mark" || row.event === "stop") {
        tally[row.action] = (tally[row.action] ?? 0) + 1;
      }
    }
    return tally;
  }, [rows]);

  const handleDownloadCsv = useCallback(() => {
    downloadTextFile(
      artefactFilename("csv"),
      formatArtefactCsv(rowsRef.current),
      "text/csv;charset=utf-8"
    );
  }, []);

  const handleDownloadJson = useCallback(() => {
    downloadTextFile(
      artefactFilename("json"),
      formatArtefactJson(rowsRef.current),
      "application/json;charset=utf-8"
    );
  }, []);

  const handleFinish = useCallback(() => {
    let finalRows = rowsRef.current;
    if (activeRef.current?.kind === "span") {
      finalRows = closeActiveSpan(activeRef.current, true, false);
    } else if (activeRef.current !== null) {
      setActiveSync(null);
    }
    finish({
      count: finalRows.length,
      events: finalRows,
    });
  }, [closeActiveSpan, finish, setActiveSync]);

  const busy = active !== null;

  return (
    <div className="mx-auto flex h-full w-full max-w-5xl flex-col gap-4 overflow-y-auto px-6 py-4">
      <div className="space-y-1">
        <h1 className="type-heading text-ink">{t("title")}</h1>
        <p className="max-w-3xl text-[14px] leading-relaxed text-ink-2">
          {t("subtitle")}
        </p>
      </div>

      {/* Live 4-channel Raw / Cleaned / Overlay EEG oscilloscope & preprocessing handler strip */}
      <ArtefactLiveMonitor
        bufferRef={monitorBufRef}
        hasSignal={Boolean(ctx.signal)}
        classification={classification}
      />

      {/* Active countdown / NOW / 1-minute span stage banner */}
      {active && (
        <div
          role="status"
          aria-live="assertive"
          className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border border-white/15 bg-white/[0.05] px-6 py-5 text-center"
        >
          {active.kind === "countdown" && (
            <>
              <p className="text-[13px] font-medium tracking-wide text-ink-2">
                {t("getReady")}
              </p>
              <p className="text-xl font-semibold text-ink">
                {t(`actions.${active.action}`)}
              </p>
              <p className="text-6xl font-bold tabular-nums text-sky-300">
                {Math.max(1, Math.ceil(active.remainingMs / 1000))}
              </p>
              <Button variant="ghost" onClick={() => setActiveSync(null)}>
                {t("cancelCountdown")}
              </Button>
            </>
          )}

          {active.kind === "now" && (
            <>
              <p className="text-3xl font-bold tracking-tight text-amber-300">
                {t("doItNow", { action: t(`actions.${active.action}`) })}
              </p>
              <p className="text-[13px] tabular-nums text-ink-2">
                {t("stampedAt", {
                  ms: active.stampedMs.toFixed(1),
                  clock: t(`clock.${active.clock}`),
                })}
              </p>
            </>
          )}

          {active.kind === "span" && (
            <>
              {active.action === "eyes_open" && (
                <FixationCross label={tKinds("fixation.label")} />
              )}
              <p className="text-lg font-medium text-ink">
                {active.action === "eyes_open"
                  ? t("spanEyesOpen")
                  : end_tone
                    ? t("spanEyesClosed")
                    : t("spanEyesClosedSilent")}
              </p>
              <p className="text-4xl font-semibold tabular-nums text-sky-300">
                {t("secondsRemaining", {
                  seconds: (active.remainingMs / 1000).toFixed(1),
                })}
              </p>
              <Button
                variant="ghost"
                onClick={() => closeActiveSpan(active, true, false)}
              >
                {t("stopSpanEarly")}
              </Button>
            </>
          )}
        </div>
      )}

      {/* The 8 calibration action buttons */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {ARTEFACT_ACTIONS.map((item) => {
          const count = counts[item.id] ?? 0;
          const isCurrent = active !== null && active.action === item.id;
          return (
            <button
              key={item.id}
              type="button"
              disabled={busy}
              onClick={() => startAction(item.id)}
              className={`flex flex-col items-start justify-between gap-2 rounded-[var(--radius-card)] border px-4 py-3 text-left transition ${
                isCurrent
                  ? "border-sky-400/70 bg-sky-400/15 text-ink"
                  : busy
                    ? "cursor-not-allowed border-white/10 bg-white/[0.02] text-ink-3 opacity-55"
                    : "cursor-pointer border-white/15 bg-white/[0.04] text-ink hover:border-sky-400/50 hover:bg-white/[0.08]"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="font-mono text-[12px] font-semibold text-sky-300">
                  {t("codeBadge", { code: item.code })}
                </span>
                <div className="flex items-center gap-1.5">
                  {count > 0 && (
                    <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-300">
                      {t("countBadge", { count })}
                    </span>
                  )}
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-ink-3">
                    {t("shortcutKey", { key: item.shortcut })}
                  </span>
                </div>
              </div>
              <span className="text-[15px] font-medium leading-snug">
                {t(`actions.${item.id}`)}
              </span>
              <span className="text-[12px] text-ink-3">
                {item.mode === "span"
                  ? end_tone
                    ? t("modeSpan", { seconds: eye_span_s })
                    : t("modeSpanSilent", { seconds: eye_span_s })
                  : t("modeCountdown", { seconds: countdown_s })}
              </span>
            </button>
          );
        })}
      </div>

      {/* Live millisecond sequence table & instant download controls */}
      <div className="flex min-h-0 flex-1 flex-col rounded-[var(--radius-card)] border border-white/12 bg-white/[0.025]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <h2 className="text-[14px] font-medium text-ink">
            {t("logTitle", { count: rows.length })}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              disabled={rows.length === 0}
              onClick={handleDownloadCsv}
            >
              {t("downloadCsv")}
            </Button>
            <Button
              variant="ghost"
              disabled={rows.length === 0}
              onClick={handleDownloadJson}
            >
              {t("downloadJson")}
            </Button>
            <Button onClick={handleFinish}>{t("finish")}</Button>
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="flex flex-1 items-center justify-center px-6 py-6 text-center text-[13px] text-ink-3">
            {t("logEmpty")}
          </div>
        ) : (
          <div className="max-h-56 overflow-y-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0 bg-neutral-950/95 text-[11px] uppercase tracking-wider text-ink-3">
                <tr>
                  <th className="px-4 py-2 font-medium">{t("colIndex")}</th>
                  <th className="px-4 py-2 font-medium">{t("colAction")}</th>
                  <th className="px-4 py-2 font-medium">{t("colMarker")}</th>
                  <th className="px-4 py-2 text-right font-medium">
                    {t("colTimeMs")}
                  </th>
                  <th className="px-4 py-2 font-medium">{t("colClock")}</th>
                  <th className="px-4 py-2 font-medium">{t("colDetected")}</th>
                  <th className="px-4 py-2 text-right font-medium">
                    {t("colDurationMs")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {rows.map((row) => (
                  <tr key={row.index} className="text-ink-2">
                    <td className="px-4 py-2 font-mono text-[12px] tabular-nums text-ink-3">
                      {row.index}
                    </td>
                    <td className="px-4 py-2 font-medium text-ink">
                      {t(`actions.${row.action}`)}
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                          row.event === "mark"
                            ? "bg-amber-400/20 text-amber-300"
                            : row.event === "start"
                              ? "bg-sky-400/20 text-sky-300"
                              : "bg-emerald-400/20 text-emerald-300"
                        }`}
                      >
                        {row.event === "stop" && row.early
                          ? t("edge.stopEarly")
                          : t(`edge.${row.event}`)}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums text-ink">
                      {t("msCell", { ms: row.t_ms.toFixed(2) })}
                    </td>
                    <td className="px-4 py-2 text-[12px] text-ink-3">
                      {t(`clock.${row.clock}`)}
                    </td>
                    <td className="px-4 py-2 text-[12px] text-ink-2">
                      {row.live_flags.length === 0
                        ? ctx.signal
                          ? t("monitor.cleanShort")
                          : t("emptyCell")
                        : row.live_flags
                            .map((f) =>
                              t.has(`monitor.flags.${f}.pill` as never)
                                ? t(`monitor.flags.${f}.pill` as never)
                                : f
                            )
                            .join(", ")}
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums text-ink-3">
                      {row.duration_ms === null
                        ? t("emptyCell")
                        : t("msCell", { ms: row.duration_ms.toFixed(2) })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export const artefactCheckTaskKind: TaskKind<ArtefactCheckConfig> = {
  name: "artefact-check",
  configSchema: artefactCheckConfigSchema,
  Renderer: ArtefactCheckRenderer,
};
