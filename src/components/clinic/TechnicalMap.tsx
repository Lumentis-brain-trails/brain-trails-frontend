"use client";

/**
 * The carer's map of a patient (backend plan V6, guide 05 §2, decision V6-0004).
 *
 * The person's own landscape read like a topographic map: one layer at a time, contours
 * at round values from above (relief one tap away), hatching where too few windows went
 * to say anything, one session's trail tied to its signal, and two periods side by side
 * on the current drawing with one scale and one legend. The caption is part of the map:
 * sessions, minutes, drawing and date are always under it, on paper too.
 *
 * Nothing here is an opinion. A value is a number with its unit; a difference between two
 * periods is left to the reader. `src/i18n/landscapeWords.test.ts` holds the words that
 * may never appear.
 */
import "@/app/glass.css";
import { useLocale, useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useCallback, useId, useMemo, useState } from "react";
import { type Camera } from "@/components/compare/LandscapeSurface";
import {
  Button,
  ErrorBanner,
  Input,
  Segmented,
  Select,
  Skeleton,
} from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { useErrorMessage } from "@/lib/errorMessage";
import {
  type ScoreMetric,
  layerTasks,
  taskMetrics,
} from "@/lib/landscapeLayers";
import { gameFill, tint } from "@/lib/mapInk";
import { useResultsSource } from "@/lib/resultsSource";
import {
  type DayRange,
  LAYERS,
  type LayerChoice,
  type LayerName,
  type MapField,
  type MapUnit,
  commonLevels,
  dayOf,
  defaultChoice,
  halves,
  layerField,
  namedAreas,
  nearestWindow,
  readAt,
  timeField,
} from "@/lib/technicalMap";
import { Hatch, MapPlate } from "./MapPlate";
import { TrailTrace } from "./TrailTrace";
import styles from "./technicalMap.module.css";
import {
  type MapPeriodData,
  useTechnicalMap,
  useTrace,
} from "./useTechnicalMap";

const MapRelief = dynamic(
  () => import("./MapRelief").then((m) => m.MapRelief),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[420px]" />,
  }
);

const WHOLE: DayRange[] = [{ from: null, to: null }];

/** A number in its unit, as it is written on a line, in the legend and under a finger. */
function useValueFormat() {
  const t = useTranslations("technicalMap.unit");
  const locale = useLocale();
  return useCallback(
    (unit: MapUnit, value: number, exact = false) => {
      const digits =
        unit === "ms" ? 0 : unit === "dprime" ? (exact ? 2 : 1) : exact ? 1 : 2;
      const v = value.toLocaleString(locale, { maximumFractionDigits: digits });
      if (unit === "ms") return t("ms", { v });
      if (unit === "dprime") return v;
      return t("percent", { v });
    },
    [locale, t]
  );
}

/** Far enough for the corner nearest the reader, and low enough to have it in the frame. */
const WHOLE_MAP: Camera = {
  eye: { x: 1.3, y: -1.55, z: 1.2 },
  up: { x: 0, y: 0, z: 1 },
  center: { x: 0, y: 0, z: -0.38 },
};

export function TechnicalMap({
  subjectId,
  code,
}: {
  subjectId: string;
  /** The person's code, for the printed page: never a name. */
  code?: string;
}) {
  const t = useTranslations("technicalMap");
  const tMap = useTranslations("clinic.map");
  const locale = useFormatLocale();
  const errorMessage = useErrorMessage();
  const formatValue = useValueFormat();
  const { recordings } = useResultsSource();
  const hatchId = `legend${useId().replace(/\W/g, "")}`;

  const [layer, setLayer] = useState<LayerName>("time");
  const [band, setBand] = useState<string | null>(null);
  const [scored, setScored] = useState<string | null>(null);
  const [relief, setRelief] = useState(false);
  const [camera, setCamera] = useState<Camera>(WHOLE_MAP);
  const [ranges, setRanges] = useState<[DayRange, DayRange] | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const [under, setUnder] = useState<{ plate: number; text: string } | null>(
    null
  );

  const shownRanges = ranges ?? WHOLE;
  const { landscape, sessions, periods, moved, error } = useTechnicalMap(
    subjectId,
    shownRanges,
    layer !== "time"
  );
  const map = landscape.data;

  // sessions with a trail on this drawing, newest first, as the list comes
  const trails = map?.trails;
  const recorded = useMemo(
    () =>
      (sessions.data ?? []).filter(
        (s) => s.recording_id !== null && trails?.[s.recording_id] !== undefined
      ),
    [sessions.data, trails]
  );
  const days = useMemo(
    () => recorded.map((s) => dayOf(s.started_at)),
    [recorded]
  );
  const split = useMemo(() => halves(days), [days]);

  const source = periods.find((p) => p.layers)?.layers;
  const choice = useMemo((): LayerChoice | null => {
    const start = defaultChoice(layer, source);
    if (start?.layer === "band" && band && source?.bands?.names.includes(band))
      return { layer: "band", band };
    if (start?.layer === "score" && scored) {
      const [metric, task] = split2(scored);
      if (source && taskMetrics(source, task).includes(metric as ScoreMetric))
        return { layer: "score", task, metric: metric as ScoreMetric };
    }
    return start;
  }, [band, layer, scored, source]);

  const fields = useMemo(
    () =>
      periods.map(({ period, layers }): MapField | null => {
        if (!map || !period || !choice) return null;
        if (choice.layer === "time") return timeField(period, map);
        return layers ? layerField(layers, choice) : null;
      }),
    [map, choice, periods]
  );
  const min = periods.find((p) => p.period)?.period?.min_windows ?? 20;
  const levels = useMemo(() => commonLevels(fields, min), [fields, min]);
  // how many seconds of signal a window stands for: the page speaks of seconds
  const any = periods.find((p) => p.period?.n_windows)?.period;
  const step = any ? (any.minutes * 60) / any.n_windows : 1;
  const seconds = (windows: number) => Math.round(windows * step);
  const names = useMemo(() => namedAreas(fields, min), [fields, min]);
  const top = useMemo(
    () =>
      Math.max(
        ...periods.map(({ period }) =>
          period
            ? Math.max(...period.density.map((row) => Math.max(...row)))
            : 0
        )
      ),
    [periods]
  );
  const unit = fields.find((f) => f?.type === "value")?.unit as
    MapUnit | undefined;
  const levelText = useCallback(
    (level: number) => formatValue(unit ?? "timeShare", level),
    [formatValue, unit]
  );

  const trail = chosen !== null ? (trails?.[chosen] ?? null) : null;
  const session = recorded.find((s) => s.recording_id === chosen);
  // the trail belongs to one session: it is drawn on the plate that session is in
  const inRange = (range: DayRange) => {
    if (!session) return false;
    const day = dayOf(session.started_at);
    return (
      (range.from === null || day >= range.from) &&
      (range.to === null || day <= range.to)
    );
  };

  if (landscape.isLoading) return <Skeleton className="h-96" />;
  if (!map)
    return (
      <section data-skin="clinic" className={styles.sheet}>
        <h3 className="text-[18px] font-semibold">{t("title")}</h3>
        <p>{tMap("none")}</p>
      </section>
    );

  const date = (iso: string | Date) =>
    new Date(iso).toLocaleDateString(locale, {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  const rangeText = (range: DayRange) => {
    // a trail older than the sessions known here: no first day is made up for it
    const every = Object.keys(map.trails ?? {}).length <= recorded.length;
    const first = range.from ?? (every || recordings ? days.at(-1) : undefined);
    const last = range.to ?? days[0];
    if (!first || !last) return t("period.whole");
    return t("period.range", {
      from: date(`${first}T12:00:00`),
      to: date(`${last}T12:00:00`),
    });
  };
  // the program writes these two blocks, in English; every other name is its author's
  const nameOf = (task: string) =>
    task === "Eyes open"
      ? t("rest.open")
      : task === "Eyes closed"
        ? t("rest.closed")
        : task;
  const layerWords = !choice
    ? t(`layers.${layer}`)
    : choice.layer === "band"
      ? t("is.band", { band: choice.band })
      : choice.layer === "score"
        ? t(`is.${choice.metric}`, { task: nameOf(choice.task) })
        : t(`is.${choice.layer}`);

  const point = (
    plate: number,
    field: MapField,
    place: { x: number; y: number } | null,
    tapped: boolean
  ) => {
    if (!place) return setUnder(null);
    const read = readAt(field, map, min, place.x, place.y);
    if (read)
      setUnder({
        plate,
        text: !read.known
          ? t("read.few", { min: seconds(min) })
          : t("read.value", {
              value:
                "name" in read
                  ? read.name
                  : formatValue(
                      field.type === "value" ? field.unit : "timeShare",
                      read.value,
                      true
                    ),
              windows: seconds(read.windows),
            }),
      });
    if (!tapped || !trail || !inRange(shownRanges[plate])) return;
    const reach = (map.bounds[1] - map.bounds[0]) * 0.08;
    const window = nearestWindow(trail, place.x, place.y, reach);
    if (window !== null) setAt(window);
  };

  const print = () => {
    const page = document.documentElement;
    page.dataset.printMap = "";
    window.addEventListener("afterprint", () => delete page.dataset.printMap, {
      once: true,
    });
    window.print();
  };

  const setDay = (k: 0 | 1, end: keyof DayRange, value: string) =>
    setRanges((now) => {
      if (!now) return now;
      const next: [DayRange, DayRange] = [{ ...now[0] }, { ...now[1] }];
      next[k][end] = value || null;
      return next;
    });
  const bands = source?.bands?.names ?? [];
  const scores = source
    ? layerTasks(source).flatMap((task) =>
        taskMetrics(source, task).map((metric) => ({ task, metric }))
      )
    : [];

  return (
    <section
      data-skin="clinic"
      data-theme="light"
      className={styles.sheet}
      aria-label={t("title")}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-80">
          <h3 className="text-[18px] font-semibold">
            {t("title")}
            {code && <span className={styles.onlyPrint}>{code}</span>}
          </h3>
          <p className="max-w-[70ch] text-[14px] text-ink-2">
            <span className="font-medium text-ink">{layerWords}.</span>{" "}
            {t("intro")}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          className={styles.screenOnly}
          onClick={print}
        >
          {t("print")}
        </Button>
      </header>

      <div className={`${styles.controls} ${styles.screenOnly}`}>
        <Group label={t("show")}>
          <Segmented
            label={t("show")}
            value={layer}
            onChange={setLayer}
            options={LAYERS.map((value) => ({
              value,
              label: t(`layers.${value}`),
            }))}
          />
        </Group>
        {choice?.layer === "band" && (
          <Group label={t("bandLabel")}>
            <Select
              aria-label={t("bandLabel")}
              value={choice.band}
              onChange={(e) => setBand(e.target.value)}
            >
              {bands.map((name) => (
                <option key={name} value={name}>
                  {t("band", { band: name })}
                </option>
              ))}
            </Select>
          </Group>
        )}
        {choice?.layer === "score" && (
          <Group label={t("scoreLabel")}>
            <Select
              aria-label={t("scoreLabel")}
              value={`${choice.metric}:${choice.task}`}
              onChange={(e) => setScored(e.target.value)}
            >
              {scores.map(({ task, metric }) => (
                <option key={`${metric}:${task}`} value={`${metric}:${task}`}>
                  {t(`score.${metric}`, { task: nameOf(task) })}
                </option>
              ))}
            </Select>
          </Group>
        )}
        <Group label={t("view")}>
          <Segmented
            label={t("view")}
            value={relief ? "relief" : "contours"}
            onChange={(v) => setRelief(v === "relief")}
            options={(["contours", "relief"] as const).map((value) => ({
              value,
              label: t(`views.${value}`),
            }))}
          />
        </Group>
        {split && (
          <Group label={t("period.label")}>
            <Segmented
              label={t("period.label")}
              value={ranges ? "two" : "whole"}
              onChange={(v) => setRanges(v === "two" ? split : null)}
              options={(["whole", "two"] as const).map((value) => ({
                value,
                label: t(`period.${value}`),
              }))}
            />
          </Group>
        )}
      </div>

      {ranges && (
        <div className={`${styles.controls} ${styles.screenOnly}`}>
          {([0, 1] as const).map((k) => (
            <Group key={k} label={t("period.name", { n: k + 1 })}>
              <div className={styles.dates}>
                {(["from", "to"] as const).map((end) => (
                  <Input
                    key={end}
                    type="date"
                    aria-label={t(`period.${end}`, { n: k + 1 })}
                    value={ranges[k][end] ?? ""}
                    onChange={(e) => setDay(k, end, e.target.value)}
                  />
                ))}
              </div>
            </Group>
          ))}
        </div>
      )}

      {error !== null && <ErrorBanner message={errorMessage(error)} />}
      {moved && <p role="status">{t("moved")}</p>}

      <div className={styles.plates} data-two={ranges ? "" : undefined}>
        {periods.map((data, k) => (
          <figure
            key={k}
            className={`${styles.figure} ${ranges ? "" : styles.one}`}
          >
            <b className="text-[15px]">
              {ranges
                ? t("period.heading", {
                    n: k + 1,
                    range: rangeText(data.range),
                  })
                : rangeText(data.range)}
            </b>
            <Plate
              data={data}
              field={fields[k]}
              waiting={error === null && (choice !== null || !source)}
            >
              {(field) =>
                relief && data.period ? (
                  <MapRelief
                    landscape={map}
                    period={data.period}
                    top={top}
                    field={field}
                    levels={levels}
                    names={names}
                    camera={camera}
                    onCamera={setCamera}
                    height={ranges ? 380 : 520}
                    title={t("aria", { layer: layerWords })}
                  />
                ) : (
                  <MapPlate
                    landscape={map}
                    field={field}
                    levels={levels}
                    format={levelText}
                    names={names}
                    min={min}
                    label={t("aria", { layer: layerWords })}
                    trail={inRange(data.range) ? trail : null}
                    cursor={at}
                    startLabel={t("trail.start")}
                    endLabel={t("trail.end")}
                    onPoint={(place, tapped) => point(k, field, place, tapped)}
                  />
                )
              }
            </Plate>
            <figcaption className="text-[14px] text-ink-2">
              {data.period && (
                <>
                  {t("caption.data", {
                    sessions: data.period.sessions,
                    minutes: data.period.minutes,
                  })}{" "}
                  {t("caption.map", {
                    epoch: map.epoch ?? 1,
                    date: date(map.built_at),
                  })}
                  {data.period.missing > 0 && (
                    <> {t("caption.missing", { n: data.period.missing })}</>
                  )}
                </>
              )}
              <span className={`block min-h-5 text-ink ${styles.screenOnly}`}>
                {under?.plate === k && !relief ? under.text : ""}
              </span>
            </figcaption>
          </figure>
        ))}
      </div>

      <div className={styles.legend}>
        {unit !== undefined && levels.length > 0 && (
          <div>
            <b className="mb-1 block font-medium">{layerWords}</b>
            <ul className={styles.scale}>
              {Array.from({ length: levels.length + 1 }, (_, k) => (
                <li key={k}>
                  <i style={{ background: tint(k, levels.length + 1) }} />
                  <span>{k < levels.length ? levelText(levels[k]) : ""}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {fields.some((f) => f?.type === "area") &&
          names.map((name, k) => (
            <span key={name} className={styles.key}>
              <i
                className={`${styles.swatch} not-italic`}
                style={{ background: gameFill(k) }}
              >
                {k + 1}
              </i>
              {nameOf(name)}
            </span>
          ))}
        <span className={styles.key}>
          <svg width="26" height="20" aria-hidden>
            <defs>
              <Hatch id={hatchId} />
            </defs>
            <rect
              x="0.5"
              y="0.5"
              width="25"
              height="19"
              fill={relief ? "#ffffff" : `url(#${hatchId})`}
              stroke="#22323c"
            />
          </svg>
          {t("few", { min: seconds(min) })}
        </span>
      </div>
      {ranges && <p className="text-[14px] text-ink-2">{t("period.note")}</p>}

      {!relief && recorded.length > 0 && (
        <div className="grid gap-3">
          <div className={`${styles.controls} ${styles.screenOnly}`}>
            <Group label={t("trail.label")}>
              <Select
                aria-label={t("trail.label")}
                value={chosen ?? ""}
                onChange={(e) => {
                  setChosen(e.target.value || null);
                  setAt(e.target.value ? 0 : null);
                }}
              >
                <option value="">{t("trail.none")}</option>
                {recorded.map((s) => (
                  <option key={s.id} value={s.recording_id!}>
                    {t("trail.session", {
                      date: date(s.started_at),
                      title: s.params?.program ? t("trail.program") : s.title,
                    })}
                  </option>
                ))}
              </Select>
            </Group>
            {trail && at !== null && (
              <label className="grid flex-1 basis-60 gap-1 text-[13px]">
                {t("trail.second", { s: String(Math.round(trail.t[at])) })}
                <input
                  type="range"
                  min={0}
                  max={trail.t.length - 1}
                  value={at}
                  onChange={(e) => setAt(Number(e.target.value))}
                  className="h-9 w-full accent-(--accent)"
                />
              </label>
            )}
          </div>
          {trail && chosen && at !== null && (
            <>
              {ranges && !ranges.some(inRange) && <p>{t("trail.outside")}</p>}
              {recordings && (
                <>
                  <p className="text-[14px] text-ink-2">{t("trail.hint")}</p>
                  <Trace recordingId={chosen} at={trail.t[at]} />
                </>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

/** `metric:task`; the task may hold a colon of its own. */
function split2(value: string): [string, string] {
  const k = value.indexOf(":");
  return [value.slice(0, k), value.slice(k + 1)];
}

function Group({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.group}>
      <span className="text-[13px] text-ink-2">{label}</span>
      {children}
    </div>
  );
}

/** One period's drawing, or why there is none. */
function Plate({
  data,
  field,
  waiting,
  children,
}: {
  data: MapPeriodData;
  field: MapField | null;
  waiting: boolean;
  children: (field: MapField) => React.ReactNode;
}) {
  const t = useTranslations("technicalMap");
  if (data.period?.sessions === 0)
    return <p className="self-start py-6">{t("empty.period")}</p>;
  if (field) return <div>{children(field)}</div>;
  // the layer's answer came and has nothing for this period
  if (data.period && data.layers)
    return <p className="self-start py-6">{t("empty.layer")}</p>;
  return waiting ? <Skeleton className="h-80" /> : null;
}

function Trace({ recordingId, at }: { recordingId: string; at: number }) {
  const t = useTranslations("technicalMap");
  const trace = useTrace(recordingId, at);
  if (trace.isError) return <p>{t("trace.unavailable")}</p>;
  if (!trace.data) return <Skeleton className="h-44" />;
  return <TrailTrace data={trace.data} at={at} />;
}
