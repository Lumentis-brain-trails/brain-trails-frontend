"use client";

/**
 * How a patient is doing, on one page of paper (plan V6, sprint 5): what asks for
 * somebody today, the path, how often each game is played and at which level, each
 * game's threshold, the readings at rest. Everything else is a tab away.
 *
 * "How often they play" counts every round the person finished: those of the sessions,
 * a session stopped before its end included, and those played on their own, which are
 * listed one by one in the sessions' tab.
 *
 * Values and dates, no judgement: a change is written only when the backend lists one,
 * which it does where the measure's own movement is known and exceeded (gap L15), and
 * nobody is compared with anybody (gap L23).
 */
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Card, ErrorBanner, Skeleton } from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { useErrorMessage } from "@/lib/errorMessage";
import { useFeature } from "@/lib/features";
import { formatDate } from "@/lib/format";
import { isGameMeasure, isNamed, useMeasureWords } from "@/lib/measures";
import { type Subject, subjectLabel } from "@/lib/subjects";
import { type Timeline, type TimelineGame, useTimeline } from "@/lib/therapy";
import { MeasureChart } from "./MeasureChart";
import { PatientProgram } from "./PatientProgram";

export function PatientOverview({
  subject: s,
  weeks,
}: {
  subject: Subject;
  weeks: number;
}) {
  const programs = useFeature("programs");
  return (
    <div className="space-y-5 print:space-y-3">
      <Attention subject={s} />
      {programs && (
        <PatientProgram
          subjectId={s.id}
          name={subjectLabel(s)}
          canEdit={s.archived_at == null && s.left_at == null}
        />
      )}
      <PatientMeasures subjectId={s.id} weeks={weeks} />
    </div>
  );
}

/** The numbers of the period and nothing to do: what anybody who may read them sees. */
export function PatientMeasures({
  subjectId,
  weeks,
}: {
  subjectId: string;
  weeks: number;
}) {
  const errorMessage = useErrorMessage();
  const timeline = useTimeline(subjectId, true, weeks);
  if (timeline.isPending) return <Skeleton className="h-64" />;
  if (timeline.isError)
    return <ErrorBanner message={errorMessage(timeline.error)} />;
  return <Measures data={timeline.data} />;
}

/** What asks for somebody, one line each, with the way to deal with it. */
function Attention({ subject: s }: { subject: Subject }) {
  const t = useTranslations("clinic.attention");
  const locale = useFormatLocale();
  const day = (iso: string) => formatDate(iso, locale);
  const last = s.program?.last_session_on ?? s.last_session_at;
  const lines: { key: string; text: string; to?: [string, string] }[] = [];
  if (s.left_at)
    lines.push({ key: "left", text: t("left", { date: day(s.left_at) }) });
  if (s.program?.stopped)
    lines.push({
      key: "stopped",
      text: last ? t("stopped", { date: day(last) }) : t("stoppedNever"),
    });
  if (s.waiting_since)
    lines.push({
      key: "waiting",
      text: t("waiting", { date: day(s.waiting_since) }),
      to: ["messages", t("answer")],
    });
  if (s.needs === "behind") lines.push({ key: "behind", text: t("behind") });
  if (s.headband_stopped_at)
    lines.push({
      key: "band",
      text: t("band", { date: day(s.headband_stopped_at) }),
    });
  if (s.consent_at == null)
    lines.push({
      key: "consent",
      text: t("consent"),
      to: ["file", t("file")],
    });
  if (s.needs_acceptance) lines.push({ key: "accept", text: t("accept") });
  if (lines.length === 0) return null;
  return (
    <Card className="c-card border-ink-3 p-4!">
      <h3 className="text-[14px] font-semibold">{t("title")}</h3>
      <ul className="mt-1 space-y-1">
        {lines.map(({ key, text, to }) => (
          <li key={key}>
            {text}{" "}
            {to && (
              <Link
                href={`?tab=${to[0]}`}
                className="c-noprint font-semibold underline underline-offset-4"
              >
                {to[1]}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Measures({ data }: { data: Timeline }) {
  const t = useTranslations("clinic");
  const words = useMeasureWords();
  const games = data.measures.filter((m) => isGameMeasure(m.key));
  // the tasks of the protocols keep their place after the readings
  const rest = data.measures.filter((m) => !isGameMeasure(m.key));
  const group = (list: typeof games) => (
    <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 print:grid-cols-4">
      {list.map((m) => (
        <MeasureChart
          key={m.key}
          measure={m}
          sessions={data.sessions}
          since={data.since}
          until={data.until}
        />
      ))}
    </div>
  );
  // a reading nobody could take in this period is still said, with why
  const never = new Map<string, number>();
  for (const session of data.sessions)
    for (const key of Object.keys(session.reasons ?? {}))
      if (isNamed(key) && !data.measures.some((m) => m.key === key))
        never.set(key, (never.get(key) ?? 0) + 1);
  const reasonOf = (key: string) =>
    data.sessions.find((x) => x.reasons?.[key])?.reasons?.[key] as {
      code: string;
    };
  return (
    <>
      {(data.games ?? []).length > 0 && <Played games={data.games ?? []} />}
      <section>
        <h3 className="type-heading">{t("games.title")}</h3>
        {games.length > 0 ? (
          group(games)
        ) : (
          <p className="mt-1 text-ink-2">{t("games.none")}</p>
        )}
      </section>
      <section>
        <h3 className="type-heading">{t("rest.title")}</h3>
        {rest.length > 0 ? (
          group(rest)
        ) : (
          <p className="mt-1 text-ink-2">{t("rest.none")}</p>
        )}
        {never.size > 0 && rest.length > 0 && (
          <ul className="mt-2 text-[13px] text-ink-2">
            {[...never].map(([key, n]) => (
              <li key={key}>
                {words.name(key)}:{" "}
                {t("chart.missing", { n, reason: words.reason(reasonOf(key)) })}
              </li>
            ))}
          </ul>
        )}
      </section>
      {data.measures.length > 0 && (
        <p className="max-w-[90ch] print:max-w-none text-[13px] text-ink-3">
          {t("chart.legend")}
        </p>
      )}
      <section>
        <h3 className="type-heading">{t("changes.title")}</h3>
        <Changes data={data} />
      </section>
    </>
  );
}

/**
 * Each game in the period, one line: the level it is at now, when it was last played,
 * and how many rounds in sessions and on their own. Counts and dates, as everything
 * here: how often somebody plays is never said to be much or little.
 */
function Played({ games }: { games: readonly TimelineGame[] }) {
  const t = useTranslations("clinic.played");
  const words = useMeasureWords();
  const locale = useFormatLocale();
  const alone = games.some((g) => g.alone > 0);
  return (
    <section>
      <h3 className="type-heading">{t("title")}</h3>
      <p className="mt-1 max-w-[90ch] print:max-w-none text-[13px] text-ink-3">
        {t("intro")}
      </p>
      <Card inset className="mt-2 overflow-x-auto">
        <table className="c-table min-w-[560px]">
          <thead>
            <tr>
              <th scope="col">{t("head.game")}</th>
              <th scope="col">{t("head.level")}</th>
              <th scope="col">{t("head.last")}</th>
              <th scope="col">{t("head.sessions")}</th>
              <th scope="col">{t("head.alone")}</th>
            </tr>
          </thead>
          <tbody>
            {games.map((g) => (
              <tr key={g.exercise}>
                <td className="font-semibold">
                  {words.where(`game.${g.exercise}.level`) ?? g.exercise}
                </td>
                <td className="tabular-nums">{g.level ?? "–"}</td>
                <td>
                  {g.last_played_at
                    ? formatDate(g.last_played_at, locale)
                    : t("notYet")}
                </td>
                <td>{t("rounds", { n: g.in_sessions })}</td>
                <td>{t("rounds", { n: g.alone })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {alone && (
        <p className="c-noprint mt-2 text-[14px]">
          <Link
            href="?tab=sessions#alone"
            className="font-semibold underline underline-offset-4"
          >
            {t("seeAlone")}
          </Link>
        </p>
      )}
    </section>
  );
}

function Changes({ data }: { data: Timeline }) {
  const t = useTranslations("clinic.changes");
  const words = useMeasureWords();
  const known = data.changes.flatMap((c) => {
    const measure = data.measures.find((m) => m.key === c.key);
    return measure ? [{ ...c, unit: measure.unit }] : [];
  });
  if (known.length === 0)
    return (
      <p className="mt-1 max-w-[90ch] print:max-w-none text-ink-2">
        {t("none")}
      </p>
    );
  return (
    <ul className="mt-1 space-y-1">
      {known.map((c) => (
        <li key={c.key}>
          {t("line", {
            name: words.name(c.key),
            direction: t(c.direction as "up"),
            previous: words.value(c.key, c.previous, c.unit),
            last: words.value(c.key, c.last, c.unit),
            smallest: words.value(c.key, c.smallest_change, c.unit),
          })}
        </li>
      ))}
    </ul>
  );
}
