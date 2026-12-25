"use client";

/**
 * One measure over the weeks (plan V6, sprint 5). One mark a session, joined only within
 * a task: another level, or another version of the game, is another line (gap L5). The
 * groups differ by dash and by mark, not by colour, so a grey print tells them apart. A
 * session whose value is missing leaves a cross on the axis, and the reason below.
 *
 * A game played on its own, outside a session, is a point too (`solo`: no session, the
 * round's own id, the moment it ended): a diamond, said in words to whoever points at
 * it and in the page's legend, so that what the person chose to play is told from what
 * the path asked for.
 *
 * It never says whether the value is good, and draws no band around it (gaps L15, L23).
 */
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { formatDate } from "@/lib/format";
import {
  type Point,
  type Reason,
  linesOf,
  splitKey,
  useMeasureWords,
} from "@/lib/measures";
import type { Measure, TimelineSession } from "@/lib/therapy";

const W = 300;
const H = 92;
const TOP = 10;
const FLOOR = 74;
const DASH = [undefined, "5 3", "1.5 3", "8 3 1.5 3"];

export function MeasureChart({
  measure: m,
  sessions,
  since,
  until,
}: {
  measure: Measure;
  /** The period's sessions, for those whose value is missing. */
  sessions: readonly Pick<TimelineSession, "id" | "started_at" | "reasons">[];
  since: string;
  until: string;
}) {
  const t = useTranslations("clinic");
  const words = useMeasureWords();
  const locale = useFormatLocale();
  const points = [...m.points].sort((a, b) => (a.at < b.at ? -1 : 1));
  const last = points.at(-1);
  const lines = linesOf(points);
  const levels = [
    ...new Set(points.flatMap((p) => (p.level == null ? [] : [p.level]))),
  ].sort((a, b) => a - b);
  const missing = sessions.filter((s) => s.reasons?.[m.key]);

  const from = +new Date(since);
  const span = Math.max(1, +new Date(until) - from);
  const x = (iso: string) => 6 + ((+new Date(iso) - from) / span) * (W - 12);
  const values = points.map((p) => p.value);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const y = (v: number) =>
    hi === lo
      ? (TOP + FLOOR) / 2
      : FLOOR - 6 - ((v - lo) / (hi - lo)) * (FLOOR - 6 - TOP);
  const show = (v: number) => words.value(m.key, v, m.unit);
  const unit = words.unit(m.key, m.unit);
  const game = splitKey(m.key).game !== null;

  return (
    <Card className="c-card flex flex-col gap-1.5 p-3!">
      <h4 className="text-[14px] leading-snug font-semibold">
        {(game && words.where(m.key)) || words.what(m.key)}
      </h4>
      <p className="text-[13px] leading-snug text-ink-2">
        {[
          game ? words.what(m.key) : words.where(m.key),
          unit,
          levels.length === 1 && t("chart.level", { level: levels[0] }),
          levels.length > 1 && t("chart.levels", { levels: levels.join(", ") }),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {last && (
        <>
          <p className="flex items-baseline gap-2">
            <span className="text-[19px] font-semibold tabular-nums">
              {show(last.value)}
            </span>
            <span className="text-[13px] text-ink-3">
              {t("chart.last", { date: formatDate(last.at, locale) })}
            </span>
          </p>
          <svg
            role="img"
            aria-label={t("chart.said", {
              name: words.name(m.key),
              n: points.length,
              value: show(last.value),
              date: formatDate(last.at, locale),
            })}
            viewBox={`0 0 ${W} ${H}`}
            className="w-full text-ink"
          >
            <line
              x1="0"
              x2={W}
              y1={FLOOR}
              y2={FLOOR}
              stroke="var(--hairline-strong)"
            />
            {lines.map((line, i) => (
              <g key={`${line.level}|${line.series}|${line.measurement}`}>
                <polyline
                  points={line.points
                    .map(
                      (p) => `${x(p.at).toFixed(1)},${y(p.value).toFixed(1)}`
                    )
                    .join(" ")}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeOpacity="0.55"
                  strokeDasharray={DASH[i % DASH.length]}
                />
                {line.points.map((p) => (
                  <Mark
                    key={p.session_id ?? p.round_id ?? p.at}
                    x={x(p.at)}
                    y={y(p.value)}
                    point={p}
                  >
                    {`${formatDate(p.at, locale)}: ${show(p.value)}${
                      p.solo ? `, ${t("chart.alone")}` : ""
                    }`}
                  </Mark>
                ))}
                {levels.length > 1 && line.level !== null && (
                  <text
                    x={Math.min(W - 10, x(line.points.at(-1)!.at) + 5)}
                    y={y(line.points.at(-1)!.value) - 5}
                    fontSize="11"
                    fontWeight="600"
                    fill="currentColor"
                  >
                    {line.level}
                  </text>
                )}
              </g>
            ))}
            {missing.map((s) => (
              <path
                key={s.id}
                d={`M${x(s.started_at) - 3} ${FLOOR - 3}l6 6m0-6l-6 6`}
                stroke="var(--ink-3)"
                strokeWidth="1.4"
              />
            ))}
            <g fontSize="11" fill="var(--ink-3)">
              <text x="0" y={H - 3}>
                {formatDate(since, locale)}
              </text>
              <text x={W} y={H - 3} textAnchor="end">
                {formatDate(until, locale)}
              </text>
            </g>
          </svg>
        </>
      )}
      <p className="text-[13px] leading-snug text-ink-3">
        {[
          hi > lo && `${show(lo)} – ${show(hi)}`,
          points.length === 1 && t("chart.oneValue"),
          m.direction &&
            t.has(`direction.${m.direction}` as never) &&
            t(`direction.${m.direction as "higher_is_more"}`),
          ...missingLines(missing.map((s) => s.reasons![m.key] as Reason)).map(
            ({ n, reason }) =>
              t("chart.missing", { n, reason: words.reason(reason) })
          ),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </Card>
  );
}

/** The reasons, each once with how many sessions it holds for. */
export function missingLines(
  reasons: readonly Reason[]
): { n: number; reason: Reason }[] {
  const by = new Map<string, { n: number; reason: Reason }>();
  for (const reason of reasons) {
    const code = typeof reason === "string" ? reason : reason.code;
    const seen = by.get(code);
    // several sessions fell short by different amounts: the reason without its figures
    if (seen) by.set(code, { n: seen.n + 1, reason: code });
    else by.set(code, { n: 1, reason });
  }
  return [...by.values()];
}

/**
 * A square is the measurement round of a session with the headband, a diamond a game
 * played on its own, a disc any other round of a session.
 */
function Mark({
  x,
  y,
  point,
  children,
}: {
  x: number;
  y: number;
  point: Point;
  children: string;
}) {
  if (point.solo)
    return (
      <path
        data-mark="alone"
        d={`M${x} ${y - 4.2}L${x + 4.2} ${y}L${x} ${y + 4.2}L${x - 4.2} ${y}Z`}
        fill={point.level == null ? "currentColor" : "var(--surface)"}
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      >
        <title>{children}</title>
      </path>
    );
  return point.measurement ? (
    <rect x={x - 3} y={y - 3} width="6" height="6" fill="currentColor">
      <title>{children}</title>
    </rect>
  ) : (
    <circle
      cx={x}
      cy={y}
      r="2.6"
      fill={point.level == null ? "currentColor" : "var(--surface)"}
      stroke="currentColor"
      strokeWidth="1.3"
    >
      <title>{children}</title>
    </circle>
  );
}
