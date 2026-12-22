"use client";

/**
 * Neurofeedback on your own landscape (backend V4-0010).
 *
 * Choose where on your brain landscape a session should lead you - the focus preset,
 * computed from your own recordings, or points of your own - what you watch while you
 * train (a plane that takes off, two notes that come into tune, the ribbons drawing out
 * of their blur), and for how long. Start writes that into a protocol of yours and runs
 * it: the headband's EEG goes to the live service, which places every second of it on
 * your map, and the picture follows how close you are.
 *
 * Only your own map, in your personal workspace, with the `neurofeedback` and `live`
 * flags on. Without a map there is nothing to aim at yet: the page says so and sends you
 * to record first. It says plainly what the evidence is, and what this is not.
 */

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TargetPicker } from "@/components/neurofeedback/TargetPicker";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Segmented,
  Skeleton,
  cn,
} from "@/components/ui";
import { ApiRequestError, api } from "@/lib/api";
import {
  type BrainLandscape,
  RELIEFS,
  landscapeProblem,
} from "@/lib/brainLandscape";
import { useFeature } from "@/lib/features";
import {
  FEEDBACKS,
  GAME_FEEDBACKS,
  type Feedback,
  MINUTES,
  personalProtocol,
  saveDraft,
} from "@/lib/neurofeedback/personal";
import {
  DEFAULT_LAMBDA,
  MAX_LAMBDA,
  MAX_TEMPERATURE,
  DEFAULT_TEMPERATURE,
  DEFAULT_FLOW_DENSITY,
  flowLines,
  navigationField,
} from "@/lib/neurofeedback/navigation";
import { DEFAULT_REWARD, MAX_LAG } from "@/lib/protocol/blocks";
import { exploredBounds } from "@/lib/neurofeedback/mapView";
import { DEFAULT_GAIN, DIRECTION_LAG } from "@/lib/neurofeedback/landscape";
import type { ProtocolDetail } from "@/lib/protocol/catalog";
import { useRelief } from "@/lib/relief";
import { useCurrentWorkspace, useEdition } from "@/lib/workspace";

type Point = [number, number];
type Where = "focus" | "custom";

/** A custom point's radius, in blur widths of the map, as the preset's (backend). */
const RADIUS_SIGMAS = 1.5;

export default function NeurofeedbackPage() {
  const t = useTranslations("neurofeedback");
  const router = useRouter();
  const workspace = useCurrentWorkspace();
  const edition = useEdition();
  const nfOn = useFeature("neurofeedback");
  const liveOn = useFeature("live");
  // the games (V4-0013) are offered only where their own flag is on
  const gamesOn = useFeature("nf_games");
  const offered = useMemo(
    () => (gamesOn ? [...FEEDBACKS, ...GAME_FEEDBACKS] : FEEDBACKS),
    [gamesOn]
  );
  // your own map, in your own space: a link or a workspace switch never makes it a
  // clinic's or a lab's protocol
  const enabled = nfOn && liveOn && edition === "personal";
  const landscape = useQuery({
    queryKey: ["my-landscape"],
    queryFn: () => api.get<BrainLandscape>("landscape"),
    retry: false,
    enabled,
  });
  const map = landscape.data;
  const focus = map?.presets?.focus ?? null;
  const [where, setWhere] = useState<Where | null>(null);
  const shownWhere: Where = where ?? (focus ? "focus" : "custom");
  // points of one drawing of the map: a redrawn map (another epoch) starts them over
  const [chosen, setChosen] = useState<{ epoch: number; points: Point[] }>({
    epoch: 0,
    points: [],
  });
  const custom = useMemo<Point[]>(
    () => (map && chosen.epoch === map.epoch ? chosen.points : []),
    [chosen, map]
  );
  const setCustom = (points: Point[]) =>
    setChosen({ epoch: map?.epoch ?? 0, points });
  const [feedback, setFeedback] = useState<Feedback>("map");
  // the place to head for is a basin to fall into: wells first, here
  const [relief, setRelief] = useRelief("neurofeedback", "wells");
  const tr = useTranslations("landscape.relief");
  const [minutes, setMinutes] = useState<number>(10);
  // one mode (Andrea, 2026-12-22): heading there, then being there
  const reward = DEFAULT_REWARD;
  const [reach, setReach] = useState<number>(1);
  const [lag, setLag] = useState<number>(DIRECTION_LAG);
  const [lambda, setLambda] = useState<number>(DEFAULT_LAMBDA);
  const [temperature, setTemperature] = useState<number>(DEFAULT_TEMPERATURE);
  const [gain, setGain] = useState<number>(DEFAULT_GAIN);

  const baseRadius = useMemo(() => {
    if (focus) return focus.radius;
    if (map?.sigma) return RADIUS_SIGMAS * map.sigma;
    if (!map) return 1;
    return (map.bounds[1] - map.bounds[0]) * 0.06;
  }, [focus, map]);
  // "being there": the reward turns from heading to closeness around this distance
  const radius = baseRadius * reach;
  const points = useMemo<Point[]>(
    () =>
      shownWhere === "focus" && focus
        ? focus.points.map(([x, y]) => [x, y] as Point)
        : custom,
    [custom, focus, shownWhere]
  );
  // the navigation reward's flow lines, drawn on the map: the paths it pays for. They
  // are drawn once when the map and its targets arrive, then only on "Redraw" (Andrea,
  // 2026-12-22): the soft potential takes about half a second, and the reader should
  // know which settings the lines show.
  const [density, setDensity] = useState<number>(DEFAULT_FLOW_DENSITY);
  const [drawn, setDrawn] = useState<{
    key: string;
    epoch: number;
    lines: number[][][] | null;
  } | null>(null);
  const [drawing, setDrawing] = useState(false);
  const flowKey = JSON.stringify([
    map?.epoch,
    points,
    lambda,
    temperature,
    density,
  ]);
  const redraw = useCallback(() => {
    if (!map) return;
    setDrawing(true);
    // let the button show it is working before the half-second solve
    window.setTimeout(() => {
      const nav =
        points.length > 0
          ? navigationField(map, points, lambda, temperature)
          : null;
      const frame = exploredBounds(map, points, radius);
      const [x0, x1, y0, y1] = frame;
      const spacing = Math.max(x1 - x0, y1 - y0) / density;
      setDrawn({
        key: flowKey,
        epoch: map.epoch,
        lines: nav ? flowLines(nav, spacing, frame) : null,
      });
      setDrawing(false);
    }, 20);
  }, [density, flowKey, lambda, map, points, radius, temperature]);
  // the first drawing of a map comes by itself, once it has targets
  const firstDraw = map && points.length > 0 && drawn?.epoch !== map.epoch;
  useEffect(() => {
    if (!firstDraw) return;
    const timer = window.setTimeout(redraw, 0);
    return () => window.clearTimeout(timer);
    // only when a map first needs its lines, not on every setting
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstDraw]);
  const lines =
    map && points.length > 0 && drawn?.epoch === map.epoch ? drawn.lines : null;
  const stale = lines !== null && drawn?.key !== flowKey;

  const start = useMutation({
    mutationFn: async () => {
      if (!map) throw new Error("no map");
      const draft = personalProtocol(
        {
          targets: {
            points,
            radius,
            epoch: map.epoch,
            preset: shownWhere === "focus" && focus ? "focus" : "custom",
            reward,
            lambda,
            temperature,
            lag,
            gain,
          },
          feedback,
          minutes,
        },
        {
          ready: t("protocol.ready"),
          how: t(`protocol.how.${feedback}`),
          start: t("protocol.start"),
          label: t("protocol.label"),
          warning: t("protocol.warning"),
          map: t("protocol.map"),
        }
      );
      const id = await saveDraft(draft, t("protocol.title"), workspace);
      await api.post<ProtocolDetail>(`protocols/${id}/publish`, {});
      return id;
    },
    onSuccess: (id) => router.push(`/protocols/${id}/run`),
  });

  if (!enabled)
    return (
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <EmptyState title={t("title")} text={t("off")} />
      </main>
    );

  const problem = map ? null : landscapeProblem(problemOf(landscape.error));

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <header className="mb-6">
        <h1 className="type-title">{t("title")}</h1>
        <p className="mt-2 max-w-2xl text-pretty text-ink-2">{t("intro")}</p>
      </header>

      {landscape.isLoading && <Skeleton className="h-[420px]" />}
      {problem && (
        <EmptyState
          title={t("noMap.title")}
          text={t(problem === "building" ? "noMap.building" : "noMap.text")}
          action={
            <Link href="/protocols" className="text-accent underline">
              {t("noMap.record")}
            </Link>
          }
        />
      )}

      {map && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section aria-labelledby="nf-where">
            <h2 id="nf-where" className="type-heading mb-2">
              {t("where.title")}
            </h2>
            <div
              role="radiogroup"
              aria-labelledby="nf-where"
              className="mb-3 flex flex-wrap gap-2"
            >
              <Choice
                checked={shownWhere === "focus"}
                disabled={!focus}
                onClick={() => setWhere("focus")}
                label={t("where.focus")}
              />
              <Choice
                checked={shownWhere === "custom"}
                onClick={() => {
                  if (shownWhere === "focus" && focus && custom.length === 0)
                    setCustom(focus.points.map(([x, y]) => [x, y] as Point));
                  setWhere("custom");
                }}
                label={t("where.custom")}
              />
            </div>
            <p className="type-caption mb-3 text-ink-3">
              {shownWhere === "focus" && focus
                ? t("where.focusHelp", { windows: focus.windows })
                : focus
                  ? t("where.customHelp")
                  : t("where.noPreset")}
            </p>
            <Card className="p-2">
              <TargetPicker
                landscape={map}
                points={points}
                radius={radius}
                editable={shownWhere === "custom"}
                onChange={setCustom}
                title={t("where.map")}
                relief={relief}
                lines={lines}
                // denser lines each lighter, so the picture keeps its tone
                lineAlpha={0.3 * Math.sqrt(DEFAULT_FLOW_DENSITY / density)}
              />
              <div className="flex flex-wrap items-center gap-3 px-2 pt-2">
                <label className="flex items-center gap-2 text-[14px] text-ink-2">
                  {t("flow.density", { value: density })}
                  <input
                    type="range"
                    min={10}
                    max={80}
                    step={5}
                    value={density}
                    onChange={(e) => setDensity(Number(e.target.value))}
                    className="w-32 accent-[var(--color-accent)]"
                  />
                </label>
                <Button
                  size="sm"
                  variant={stale ? "primary" : "secondary"}
                  onClick={redraw}
                  disabled={drawing || points.length === 0}
                >
                  {drawing ? t("flow.drawing") : t("flow.redraw")}
                </Button>
                <p className="type-caption text-ink-3" aria-live="polite">
                  {points.length === 0
                    ? t("flow.noTarget")
                    : stale
                      ? t("flow.stale")
                      : t("flow.current")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 px-2 pt-2 pb-1">
                <Segmented
                  label={tr("label")}
                  value={relief}
                  onChange={setRelief}
                  options={RELIEFS.map((value) => ({
                    value,
                    label: tr(value),
                  }))}
                />
                <p className="type-caption text-ink-3">{tr("hint")}</p>
              </div>
            </Card>
          </section>

          <aside className="flex flex-col gap-6">
            <section aria-labelledby="nf-what">
              <h2 id="nf-what" className="type-heading mb-2">
                {t("what.title")}
              </h2>
              <div
                role="radiogroup"
                aria-labelledby="nf-what"
                className="grid gap-2"
              >
                {offered.map((f) => (
                  <button
                    key={f}
                    type="button"
                    role="radio"
                    aria-checked={feedback === f}
                    onClick={() => setFeedback(f)}
                    className={cn(
                      "rounded-[var(--radius-control)] border px-3 py-2 text-left transition-colors",
                      feedback === f
                        ? "border-accent bg-accent-soft"
                        : "border-hairline hover:border-hairline-strong"
                    )}
                  >
                    <span className="block text-[15px] text-ink">
                      {t(`what.${f}.label`)}
                    </span>
                    <span className="block text-[13px] text-ink-2">
                      {t(`what.${f}.text`)}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section aria-labelledby="nf-reward">
              <h2 id="nf-reward" className="type-heading mb-2">
                {t("reward.title")}
              </h2>
              <p className="type-caption text-ink-3">
                {t("reward.navigationHelp")}
              </p>
              <label className="mt-3 block text-[14px] text-ink-2">
                {t("reward.reach", { value: reach })}
                <input
                  type="range"
                  min={0.5}
                  max={3}
                  step={0.1}
                  value={reach}
                  onChange={(e) => setReach(Number(e.target.value))}
                  className="mt-1 block w-full accent-[var(--color-accent)]"
                />
                <span className="type-caption text-ink-3">
                  {t("reward.reachHelp")}
                </span>
              </label>
              <label className="mt-3 block text-[14px] text-ink-2">
                {t("reward.lag", { value: lag })}
                <input
                  type="range"
                  min={1}
                  max={MAX_LAG}
                  step={1}
                  value={lag}
                  onChange={(e) => setLag(Number(e.target.value))}
                  className="mt-1 block w-full accent-[var(--color-accent)]"
                />
                <span className="type-caption text-ink-3">
                  {t("reward.lagHelp")}
                </span>
              </label>
              <label className="mt-3 block text-[14px] text-ink-2">
                {t("reward.lambda", { value: lambda })}
                <input
                  type="range"
                  min={0}
                  max={MAX_LAMBDA}
                  step={0.5}
                  value={lambda}
                  onChange={(e) => setLambda(Number(e.target.value))}
                  className="mt-1 block w-full accent-[var(--color-accent)]"
                />
                <span className="type-caption text-ink-3">
                  {t("reward.lambdaHelp")}
                </span>
              </label>
              <label className="mt-3 block text-[14px] text-ink-2">
                {t("reward.temperature", { value: temperature })}
                <input
                  type="range"
                  min={0}
                  max={MAX_TEMPERATURE}
                  step={0.01}
                  value={temperature}
                  onChange={(e) => setTemperature(Number(e.target.value))}
                  className="mt-1 block w-full accent-[var(--color-accent)]"
                />
                <span className="type-caption text-ink-3">
                  {t("reward.temperatureHelp")}
                </span>
              </label>
              <label className="mt-3 block text-[14px] text-ink-2">
                {t("reward.gain", { value: gain })}
                <input
                  type="range"
                  min={0.05}
                  max={0.5}
                  step={0.05}
                  value={gain}
                  onChange={(e) => setGain(Number(e.target.value))}
                  className="mt-1 block w-full accent-[var(--color-accent)]"
                />
                <span className="type-caption text-ink-3">
                  {t("reward.gainHelp")}
                </span>
              </label>
            </section>

            <section aria-labelledby="nf-long">
              <h2 id="nf-long" className="type-heading mb-2">
                {t("long.title")}
              </h2>
              <div
                role="radiogroup"
                aria-labelledby="nf-long"
                className="flex gap-2"
              >
                {MINUTES.map((m) => (
                  <Choice
                    key={m}
                    checked={minutes === m}
                    onClick={() => setMinutes(m)}
                    label={t("long.minutes", { n: m })}
                  />
                ))}
              </div>
              <p className="type-caption mt-2 text-ink-3">{t("long.help")}</p>
            </section>

            {start.error && (
              <ErrorBanner
                message={
                  start.error instanceof ApiRequestError
                    ? start.error.message
                    : t("failed")
                }
              />
            )}
            <Button
              disabled={points.length === 0 || start.isPending}
              onClick={() => start.mutate()}
            >
              {start.isPending ? t("starting") : t("start")}
            </Button>
          </aside>
        </div>
      )}

      <Card inset className="mt-8 p-4">
        <h2 className="type-heading mb-2">{t("evidence.title")}</h2>
        <ul className="list-disc space-y-1 pl-5 text-[14px] text-ink-2">
          <li>{t("evidence.preset")}</li>
          <li>{t("evidence.studies")}</li>
          <li>{t("evidence.delay")}</li>
          <li>{t("evidence.not")}</li>
        </ul>
      </Card>
    </main>
  );
}

function Choice({
  checked,
  disabled = false,
  onClick,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-[14px] transition-colors disabled:opacity-40",
        checked
          ? "border-accent bg-accent-soft text-ink"
          : "border-hairline text-ink-2 hover:border-hairline-strong"
      )}
    >
      {label}
    </button>
  );
}

function problemOf(error: unknown) {
  return error instanceof ApiRequestError
    ? { status: error.status, error: { code: error.error.code } }
    : error
      ? { status: 0 }
      : null;
}
