"use client";

/**
 * Whether a person's rest and their measured game move together (plan V6, sprint 8,
 * V6-0002): the pairs declared beforehand and no other, each with its points, and a
 * coefficient only from enough sessions. The words are the statistical report's.
 *
 * `points` shows the dots alone, `indicative` says so until there are twenty sessions,
 * `shown` stands. What was left out is listed with its reason, always: a relation is as
 * good as the sessions it kept.
 */
import { useTranslations } from "next-intl";
import { Card, ErrorBanner, Skeleton } from "@/components/ui";
import { useErrorMessage } from "@/lib/errorMessage";
import { useMeasureWords } from "@/lib/measures";
import { type Association, useAssociations } from "@/lib/reports";
import { useGameName } from "./PatientProgram";

export function Associations({ subjectId }: { subjectId: string }) {
  const t = useTranslations("clinic.assoc");
  const errorMessage = useErrorMessage();
  const found = useAssociations(subjectId);
  // a measure kept for ourselves is in no report, so on no page either
  const pairs = (found.data?.pairs ?? []).filter(
    (p) => p.standing !== "internal"
  );
  return (
    <section aria-label={t("title")} className="space-y-4">
      <header>
        <h2 className="type-heading">{t("title")}</h2>
        <p className="mt-1 max-w-[76ch] text-[14px] text-ink-2">{t("how")}</p>
        {pairs.length > 0 && (
          <p className="mt-1 text-[14px] text-ink-2">
            {t("declared", { n: pairs[0].pairs_declared })}
          </p>
        )}
      </header>
      {found.isPending && <Skeleton className="h-80" />}
      {found.isError && <ErrorBanner message={errorMessage(found.error)} />}
      {found.isSuccess && pairs.length === 0 && (
        <Card className="p-4!">{t("none")}</Card>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {found.data &&
          pairs.map((pair) => (
            <Pair
              key={`${pair.pair.join()}|${pair.level}|${pair.series}`}
              pair={pair}
              indicativeFrom={found.data.indicative_from}
              shownFrom={found.data.shown_from}
            />
          ))}
      </div>
    </section>
  );
}

function Pair({
  pair: a,
  indicativeFrom,
  shownFrom,
}: {
  pair: Association;
  indicativeFrom: number;
  shownFrom: number;
}) {
  const t = useTranslations("clinic.assoc");
  const words = useMeasureWords();
  const gameName = useGameName();
  const [x, y] = a.pair;
  // a measure that repeats too loosely keeps its points and loses its number (L15)
  const loose = a.standing === "csv";
  const number = !loose && a.state !== "points" && a.rho !== null;
  // the coefficient is of the turned scale (up = shorter), so a positive one means that a
  // higher reading goes with a LOWER threshold where lower is faster, as in the report
  const lower =
    a.rho !== null && a.rho > 0 === (a.direction === "lower_is_faster");
  const wide = a.interval !== null && a.interval[0] <= 0 && a.interval[1] >= 0;
  return (
    <Card className="c-card space-y-3 p-4!">
      <div>
        <h3 className="leading-snug font-semibold">
          {t("pair", { x: words.name(x), y: words.name(y) })}
        </h3>
        <p className="text-[13px] text-ink-3">
          {t("ruler", {
            game: gameName(a.game),
            level: a.level,
            series: a.series,
          })}
        </p>
      </div>
      {a.points.length > 0 && <Scatter pair={a} />}
      <div className="space-y-1 text-[14px]">
        <p className="font-semibold">{t("n", { n: a.n })}</p>
        {number && a.rho !== null && (
          <>
            <p className="font-semibold">
              {t("rho", { rho: words.number(a.rho, 2) })}
            </p>
            <p>
              {a.interval
                ? t("interval", {
                    low: words.number(a.interval[0], 2),
                    high: words.number(a.interval[1], 2),
                  })
                : t("noInterval")}
            </p>
            {a.p_adjusted !== null && (
              <p>
                {t("p", {
                  p:
                    a.p_adjusted <= 0.001
                      ? `≤ ${words.number(0.001, 3)}`
                      : `= ${words.number(a.p_adjusted, 3)}`,
                  pairs: a.pairs_declared,
                })}
              </p>
            )}
            <p className="text-ink-2">
              {wide
                ? t("wide")
                : t(lower ? "together.lower" : "together.higher")}
            </p>
            {a.state === "indicative" && (
              <p className="font-semibold">
                {t("indicative", { shown: shownFrom })}
              </p>
            )}
          </>
        )}
        {loose && <p>{t("loose")}</p>}
        {!loose && !number && (
          <p>
            {a.reason && a.reason !== "too_few_sessions"
              ? t("noNumber", { reason: words.reason(a.reason) })
              : t("points", {
                  needed: indicativeFrom,
                  more: Math.max(0, indicativeFrom - a.n),
                })}
          </p>
        )}
        {a.standing === "unmeasured" && (
          <p className="text-ink-2">{t("unmeasured")}</p>
        )}
      </div>
      <Excluded pair={a} />
    </Card>
  );
}

/** Which sessions are not in it and why, the numbers of one reason together. */
function Excluded({ pair }: { pair: Association }) {
  const t = useTranslations("clinic.assoc");
  const words = useMeasureWords();
  const by = new Map<string, number[]>();
  for (const { session, reason } of pair.excluded)
    by.set(reason, [...(by.get(reason) ?? []), session]);
  if (by.size === 0)
    return <p className="text-[13px] text-ink-3">{t("excludedNone")}</p>;
  return (
    <div className="text-[13px] text-ink-2">
      <h4 className="font-semibold">{t("excluded")}</h4>
      <ul>
        {[...by].map(([reason, sessions]) => (
          <li key={reason}>
            {t("excludedLine", {
              n: sessions.length,
              list: sessions.sort((a, b) => a - b).join(", "),
              reason: words.reason(reason),
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}

const W = 360;
const H = 236;
const BOX = { left: 48, right: 10, top: 10, bottom: 40 };

/** Three figures an axis can carry without pretending to more precision. */
function ticks(lo: number, hi: number): number[] {
  return hi === lo ? [lo] : [lo, (lo + hi) / 2, hi];
}

/**
 * The points alone: no line through them, because the coefficient is of what is left
 * once the order is removed, and a line through these would tell another story.
 */
function Scatter({ pair: a }: { pair: Association }) {
  const t = useTranslations("clinic.assoc");
  const words = useMeasureWords();
  const [xKey, yKey] = a.pair;
  const flipped = a.direction === "lower_is_faster";
  const xs = a.points.map((p) => p[0]);
  const ys = a.points.map((p) => p[1]);
  const range = (v: number[]) => [Math.min(...v), Math.max(...v)] as const;
  const [x0, x1] = range(xs);
  const [y0, y1] = range(ys);
  const place = (
    v: number,
    lo: number,
    hi: number,
    from: number,
    to: number
  ) =>
    hi === lo ? (from + to) / 2 : from + ((v - lo) / (hi - lo)) * (to - from);
  const inner = 8;
  const px = (v: number) =>
    place(v, x0, x1, BOX.left + inner, W - BOX.right - inner);
  const bottom = H - BOX.bottom - inner;
  const py = (v: number) =>
    flipped
      ? place(v, y0, y1, BOX.top + inner, bottom)
      : place(v, y0, y1, bottom, BOX.top + inner);
  const showX = (v: number) => words.value(xKey, v, a.unit);
  const showY = (v: number) => words.value(yKey, v);
  const unit = words.unit(xKey, a.unit);
  return (
    <figure>
      <p className="text-[13px] text-ink-3">{words.name(yKey)}</p>
      <svg
        role="img"
        aria-label={t("chart", {
          x: words.name(xKey),
          y: words.name(yKey),
          n: a.n,
        })}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full max-w-[460px] text-ink"
      >
        <path
          d={`M${BOX.left} ${BOX.top}V${H - BOX.bottom}H${W - BOX.right}`}
          fill="none"
          stroke="var(--hairline-strong)"
        />
        <g fontSize="11" fill="var(--ink-2)">
          {ticks(y0, y1).map((v) => (
            <g key={v}>
              <line
                x1={BOX.left}
                x2={W - BOX.right}
                y1={py(v)}
                y2={py(v)}
                stroke="var(--hairline)"
              />
              <text x={BOX.left - 5} y={py(v) + 4} textAnchor="end">
                {showY(v)}
              </text>
            </g>
          ))}
          {ticks(x0, x1).map((v, i, all) => (
            <text
              key={v}
              x={px(v)}
              y={H - BOX.bottom + 14}
              textAnchor={
                i === 0 ? "start" : i === all.length - 1 ? "end" : "middle"
              }
            >
              {showX(v)}
            </text>
          ))}
          <text
            x={(BOX.left + W - BOX.right) / 2}
            y={H - 6}
            textAnchor="middle"
            fill="var(--ink-3)"
          >
            {`${words.name(xKey)}${unit ? ` (${unit})` : ""}`}
          </text>
        </g>
        {a.points.map(([x, y, n]) => (
          <circle
            key={n}
            cx={px(x)}
            cy={py(y)}
            r="3.4"
            fill="currentColor"
            fillOpacity="0.72"
            stroke="var(--surface)"
          >
            <title>{t("point", { n, x: showX(x), y: showY(y) })}</title>
          </circle>
        ))}
      </svg>
      {flipped && (
        <figcaption className="text-[13px] text-ink-3">{t("axis")}</figcaption>
      )}
    </figure>
  );
}
