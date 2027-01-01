"use client";

/**
 * The trail's games of today, one after the other (plan V6, sprint 3): what the APK's
 * launcher did from one button, with a moment before the first, one between two, and an
 * end, each ended by the person. The pause between two games and the end carry a
 * sentence from the trail (`TrailNote`).
 *
 * Free play in the trail's rules (`lib/exercises/trail.ts`): no session is opened and
 * the markers go nowhere; each round and its level are kept for the person by the
 * exercise block. Which games, and which are done, is read once when the page opens;
 * what is played here is remembered here, so nothing changes under the person's eyes.
 */
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { NAME } from "@/components/cast/shapes";
import { lineOf } from "@/components/cast/voice";
import { Medal } from "@/components/coins/CoinRow";
import { GAMES, isGameSlug } from "@/components/coins/games";
import {
  BigButton,
  Card,
  GlassIcon,
  IconDisc,
  Notice,
  Panel,
  Screen,
  WeekDots,
} from "@/components/glass";
import { BackButton, WayBack } from "@/components/me/WayBack";
import { GameRow } from "@/components/moments/GameRow";
import { Moment } from "@/components/moments/Moment";
import { useWeekDays } from "@/components/today/week";
import { TrailNote } from "@/components/trails/TrailNote";
import { useEntitlements } from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";
import {
  type ExerciseCard,
  localized,
  useExercises,
} from "@/lib/exercises/catalogue";
import { type ExerciseRound, useExerciseRounds } from "@/lib/exercises/rounds";
import { useReportsRead } from "@/lib/exercises/useReportsRead";
import { useTrainingScreens } from "@/lib/programs";
import { type TrailToday, trailToday } from "@/lib/today";
import { FreeGame } from "./FreeGame";

export function TrailSession({ backHref }: { backHref: string }) {
  const t = useTranslations("training.session");
  const errorMessage = useErrorMessage();
  const cards = useExercises();
  const kept = useExerciseRounds();
  const [day, setDay] = useState<TrailToday | null>(null);
  if (day) return <Day day={day} backHref={backHref} />;
  if ((cards.isError && !cards.data) || (kept.isError && !kept.data))
    return (
      <Screen>
        <WayBack href={backHref} />
        <Notice kind="problem" title={t("failedTitle")}>
          {errorMessage(cards.error ?? kept.error)}
        </Notice>
      </Screen>
    );
  if (cards.data && kept.data)
    setDay(trailToday(cards.data, kept.data, new Date()));
  return (
    <Screen>
      <WayBack href={backHref} />
    </Screen>
  );
}

type Phase =
  | { at: "before" | "between"; game: ExerciseCard }
  | { at: "playing"; game: ExerciseCard }
  | { at: "enough" }
  | { at: "done" };

function Day({ day, backHref }: { day: TrailToday; backHref: string }) {
  const t = useTranslations("training.session");
  const locale = useLocale();
  const readReports = useReportsRead();
  const [now] = useState(() => new Date());
  const [played, setPlayed] = useState<ReadonlySet<string>>(day.done);
  const [phase, setPhase] = useState<Phase>(
    // everything done already: the end, which is where the person is
    day.next ? { at: "before", game: day.next } : { at: "done" }
  );
  const nameOf = (card: ExerciseCard) =>
    localized(card.title, locale) || card.slug;

  const row = (next: ExerciseCard | null) => (
    <GameRow
      games={day.games.map((card) => ({
        slug: card.slug,
        title: nameOf(card),
        state: played.has(card.slug)
          ? "done"
          : card.slug === next?.slug
            ? "next"
            : "ready",
      }))}
    />
  );

  if (phase.at === "playing")
    return (
      <FreeGame
        key={phase.game.slug}
        card={phase.game}
        leaveLabel={t("stop")}
        onEnd={(summary) => {
          readReports();
          const done = new Set(played);
          // a game that reported a level was really played
          if (typeof summary.level === "number") done.add(phase.game.slug);
          setPlayed(done);
          if (summary.left === true) return setPhase({ at: "enough" });
          const next = day.games.find(
            (g) => g.slug !== phase.game.slug && !done.has(g.slug)
          );
          setPhase(next ? { at: "between", game: next } : { at: "done" });
        }}
      />
    );

  if (phase.at === "before" || phase.at === "between") {
    const { game } = phase;
    const between = phase.at === "between";
    const host = isGameSlug(game.slug) ? GAMES[game.slug].host : null;
    return (
      <Moment
        key={`${phase.at}-${game.slug}`}
        moment={between ? "between" : "before"}
        line={!between && host ? lineOf("before", host, now) : undefined}
        above={
          <>
            {!between && <WayBack href={backHref} />}
            {row(game)}
          </>
        }
        title={between ? t("pauseTitle") : nameOf(game)}
        text={
          between
            ? t("pauseText", { title: nameOf(game) })
            : host && t("with", { name: NAME[host] })
        }
        // a sentence from the trail in the pause between two games, never before the
        // first; without the way to "Why trails", which would leave the day half played
        extra={
          between ? (
            <TrailNote position={played.size - 1} date={now} />
          ) : undefined
        }
      >
        <BigButton
          icon="play"
          onClick={() => setPhase({ at: "playing", game })}
        >
          {t(between ? "next" : "go")}
        </BigButton>
        {between && (
          <BigButton kind="quiet" onClick={() => setPhase({ at: "enough" })}>
            {t("stop")}
          </BigButton>
        )}
      </Moment>
    );
  }

  if (phase.at === "enough")
    return (
      <Moment
        key="enough"
        moment="enough"
        title={t("enoughTitle")}
        text={t("enoughText")}
      >
        <BackButton href={backHref}>{t("close")}</BackButton>
      </Moment>
    );

  return (
    <Moment
      key="done"
      moment="done"
      title={t("doneTitle")}
      text={t("doneGames")}
      extra={
        <>
          <DayDone now={now} />
          <TrailNote position="end" date={now} more />
        </>
      }
    >
      <BackButton href={backHref}>{t("done")}</BackButton>
    </Moment>
  );
}

/** The day's stamp in its week and, to whoever has never tried it, what Pro adds. */
function DayDone({ now }: { now: Date }) {
  const t = useTranslations("training.session");
  const tToday = useTranslations("app.today");
  const rounds = useExerciseRounds().data ?? NONE;
  const days = useWeekDays(rounds, now);
  const trial =
    useEntitlements(useTrainingScreens() === true).data?.trial_available ===
    true;
  return (
    <>
      <Panel className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <Medal size={84} />
          <b className="g-heading min-w-0">{t("stamp")}</b>
        </div>
        <WeekDots label={tToday("week")} days={days} />
      </Panel>
      {trial && (
        <Card
          href="/account/plan"
          arrow
          art={
            <IconDisc>
              <GlassIcon name="path" size={28} />
            </IconDisc>
          }
          title={t("pro")}
          sub={t("proText")}
        />
      )}
    </>
  );
}

const NONE: ExerciseRound[] = [];
