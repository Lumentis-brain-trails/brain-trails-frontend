"use client";

/**
 * A session, opened (Pro and above): when it was, how long it took, and a panel per game
 * with what it trains, the level, the stars, the right answers out of all, and the game's
 * own measure in words with its unit.
 *
 * Beside a value the page says how it compares with the last one at the same level only
 * when that is good news or no news. A value that is not further the stronger way stands
 * alone: nothing is said against it (`comparison`). What the backend did not send (a
 * round with no value, a game with no stars) is simply not there.
 */
import { useLocale, useTranslations } from "next-intl";
import { use } from "react";
import { Notice, Panel } from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { GoodNews } from "@/components/progress/Picture";
import { Stars } from "@/components/statistics/Chart";
import { ComesWithPro, GameHead } from "@/components/statistics/parts";
import { useMeasureWords } from "@/components/statistics/words";
import { isTierRequired } from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";
import {
  type SessionGame,
  comparison,
  useSessionDetail,
} from "@/lib/statistics";

export default function SessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const t = useTranslations("statistics.session");
  const tSessions = useTranslations("app.me.sessions");
  const tToday = useTranslations("app.today");
  const errorMessage = useErrorMessage();
  const locale = useLocale();
  const session = useSessionDetail(id);
  const data = session.data;
  if (!data)
    return (
      <SubPage title={tSessions("title")} back="/account/sessions" returns>
        {isTierRequired(session.error) ? (
          <ComesWithPro />
        ) : (
          session.isError && (
            <Notice kind="problem">{errorMessage(session.error)}</Notice>
          )
        )}
      </SubPage>
    );
  const started = new Date(data.started_at);
  const date = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(started);
  const time = new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: "2-digit",
  }).format(started);
  return (
    <SubPage
      title={date.charAt(0).toUpperCase() + date.slice(1)}
      below={[
        t("when", { time }),
        data.minutes
          ? tToday("minutes", { minutes: Math.round(data.minutes) })
          : null,
        data.headband ? t("headband") : null,
      ]
        .filter(Boolean)
        .join(" · ")}
      back="/account/sessions"
      returns
    >
      {data.games.length === 0 && <Notice>{t("none")}</Notice>}
      <div className="g-charts">
        {data.games.map((game, index) => (
          <Game key={`${game.exercise}-${index}`} game={game} />
        ))}
      </div>
    </SubPage>
  );
}

function Game({ game }: { game: SessionGame }) {
  const t = useTranslations("statistics.session");
  const tStatistics = useTranslations("statistics");
  const words = useMeasureWords();
  const said = comparison(game);
  const answered =
    typeof game.right === "number" &&
    typeof game.total === "number" &&
    game.total > 0;
  return (
    <Panel as="section" tone="strong" className="flex flex-col gap-2">
      <GameHead slug={game.exercise} area={game.area}>
        {typeof game.level === "number" && (
          <b className="g-tag g-tag-leaf flex-none">
            {tStatistics("level", { level: game.level })}
          </b>
        )}
      </GameHead>
      {(typeof game.stars === "number" || answered) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {typeof game.stars === "number" && (
            <Stars
              stars={game.stars}
              label={t("stars", { stars: game.stars })}
            />
          )}
          {answered && (
            <span className="g-small">
              {t("right", { right: game.right!, total: game.total! })}
            </span>
          )}
        </div>
      )}
      {typeof game.value === "number" && (
        <p className="g-body m-0">
          {words.measured(game.value, game.key, game.unit)}
        </p>
      )}
      {said === "best" ? (
        <div>
          <GoodNews>{t("compare.best")}</GoodNews>
        </div>
      ) : (
        said !== null && (
          <p className="g-small m-0 font-bold">{t(`compare.${said}`)}</p>
        )
      )}
    </Panel>
  );
}
