"use client";

/**
 * Your statistics (Pro and above): the last week, month or year in a few large numbers,
 * then each game over that time as one simple line.
 *
 * A game's line is drawn from one number per round, the same whatever the level
 * (`stepOf`: the levels below it and its stars), so it never breaks: when it goes up, the
 * game got harder and the person kept up with it. One sentence at the top says so, once,
 * for every chart. Under each line: where the person is now, in a level and stars, and
 * their highest point when it is above that. The game's own measure is not on this page;
 * an opened session has it.
 *
 * A game not played in the window is not drawn, and a window with nothing in it says so
 * kindly instead of showing noughts. A Free person finds what this is and that it comes
 * with Pro, and no number at all.
 */
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Notice, Panel, Segments } from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { StepChart } from "@/components/statistics/Chart";
import {
  ComesWithPro,
  GameHead,
  useGameTitle,
} from "@/components/statistics/parts";
import { isTierRequired } from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";
import { useTrainingScreens } from "@/lib/programs";
import {
  DEFAULT_WINDOW,
  type GameStatistics,
  type StatWindow,
  type Statistics,
  WINDOWS,
  drawable,
  gamesDrawn,
  highestStep,
  levelAndStars,
  linePoints,
  scaleTop,
  stepNow,
  useStatistics,
} from "@/lib/statistics";

export default function StatisticsPage() {
  const t = useTranslations("statistics");
  const errorMessage = useErrorMessage();
  const [span, setSpan] = useState<StatWindow>(DEFAULT_WINDOW);
  const statistics = useStatistics(span, useTrainingScreens() === true);
  // a refusal is the latest word, also over numbers kept from before
  const refused = isTierRequired(statistics.error);
  const data = refused ? undefined : statistics.data;
  const drawn = data ? gamesDrawn(data) : [];
  // one scale for every game of the window: the charts read against each other
  const top = scaleTop(drawn);
  const nothing =
    data !== undefined &&
    drawn.length === 0 &&
    data.days_played === 0 &&
    data.sessions === 0;
  return (
    <SubPage title={t("title")} returns>
      {refused ? (
        <ComesWithPro />
      ) : (
        <>
          <Panel tone="strong" pad={false} className="p-2">
            <Segments
              legend={t("window.label")}
              options={WINDOWS.map((value) => ({
                value,
                label: t(`window.${value}`),
              }))}
              value={span}
              onChange={setSpan}
            />
          </Panel>
          {/* how to read every chart, said once, and only when there is one */}
          {drawn.length > 0 && (
            <Panel className="py-3">
              <p className="g-small m-0">{t("how")}</p>
            </Panel>
          )}
          {statistics.isError && !data && (
            <Notice kind="problem">{errorMessage(statistics.error)}</Notice>
          )}
          {nothing && (
            <Notice title={t(`none.${span}`)}>{t("none.text")}</Notice>
          )}
          {data && !nothing && <Totals statistics={data} span={span} />}
          {data && drawn.length > 0 && (
            <div className="g-charts">
              {drawn.map((game) => (
                <GamePanel
                  key={game.key}
                  game={game}
                  statistics={data}
                  span={span}
                  top={top}
                />
              ))}
            </div>
          )}
        </>
      )}
    </SubPage>
  );
}

/**
 * The window in three large numbers, each with its words underneath. A total is one
 * sentence of the catalogue ("11 days played") whose figure is marked, so the words agree
 * with the number and the number is written as the reader's language does.
 */
function Totals({
  statistics,
  span,
}: {
  statistics: Statistics;
  span: StatWindow;
}) {
  const t = useTranslations("statistics.totals");
  const totals = [
    { key: "days", count: statistics.days_played },
    { key: "sessions", count: statistics.sessions },
    { key: "minutes", count: statistics.minutes },
  ] as const;
  return (
    <Panel as="section" tone="strong" className="flex flex-col gap-2">
      <h2 className="g-heading m-0">{t(span)}</h2>
      {/* one thing to a screen reader: the sentence says what the numbers show */}
      <p className="sr-only">
        {t("said", {
          period: t(span),
          days: statistics.days_played,
          sessions: statistics.sessions,
          minutes: statistics.minutes,
        })}
      </p>
      <div aria-hidden className="flex gap-2.5">
        {totals.map(({ key, count }) => (
          <p key={key} className="g-small m-0 min-w-0 flex-1">
            {t.rich(key, {
              count,
              figure: (chunks) => (
                <span className="g-title block">{chunks}</span>
              ),
            })}
          </p>
        ))}
      </div>
    </Panel>
  );
}

function GamePanel({
  game,
  statistics,
  span,
  top,
}: {
  game: GameStatistics;
  statistics: Statistics;
  span: StatWindow;
  /** The top of the scale, the same for every game of the window. */
  top: number;
}) {
  const t = useTranslations("statistics.game");
  const locale = useLocale();
  const title = useGameTitle(game.exercise);
  const rounds = drawable(game.points);
  // a year is drawn week by week, a week or a month day by day
  const points = linePoints(rounds, span);
  const now = stepNow(rounds);
  const highest = highestStep(rounds);
  const day = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    ...(span === "year" ? { year: "numeric" as const } : {}),
  });
  // A year's axis begins where the person's rounds begin, when that is inside the
  // window: a year asked of ten weeks of play is those ten weeks, not a year of empty
  // paper with the line pressed against its right edge. A week and a month keep their
  // own ends: they are short enough to be read as they are.
  const began = new Date(
    span === "year"
      ? Math.max(Date.parse(statistics.since), Date.parse(rounds[0].at))
      : Date.parse(statistics.since)
  );
  if (span === "year") began.setHours(0, 0, 0, 0);
  const since =
    +began > Date.parse(statistics.since)
      ? began.toISOString()
      : statistics.since;
  const first = points[0];
  const last = points[points.length - 1];
  const on = (at: string) => day.format(new Date(at));
  const from = levelAndStars(first.step);
  const to = levelAndStars(last.step);
  return (
    <Panel as="section" tone="strong" className="flex flex-col gap-2">
      <GameHead slug={game.exercise} area={game.area} />
      <StepChart
        points={points}
        since={since}
        until={statistics.until}
        top={top}
        from={on(since)}
        to={on(statistics.until)}
        label={
          points.length > 1
            ? t("chart", {
                game: title,
                fromLevel: from.level,
                fromStars: from.stars,
                from: on(first.at),
                toLevel: to.level,
                toStars: to.stars,
                to: on(last.at),
              })
            : t("chartOne", { game: title, ...to, on: on(last.at) })
        }
      />
      {now !== null && (
        <p className="g-body m-0">{t("now", levelAndStars(now))}</p>
      )}
      {/* said only when it is above where they are now: never a step down */}
      {now !== null && highest !== null && highest > now && (
        <p className="g-small m-0">{t("highest", levelAndStars(highest))}</p>
      )}
    </Panel>
  );
}
