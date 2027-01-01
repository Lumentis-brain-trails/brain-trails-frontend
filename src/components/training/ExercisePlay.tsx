"use client";

/**
 * A game's page (plan V6, sprint 3): its world, how it is played, who comes along, one
 * button; then the game, and a short well done the person ends.
 *
 * This is free play, a practice round outside any session (`FreeGame`). A program's
 * session is not played here: it runs as a session (`TodaySession`). A link may still
 * pin a version (`?v=`) and a starting level (`?level=`).
 *
 * For whoever follows the story, the game's place in it is said before it starts: why
 * the companion asks for it, and where in the valley it is met.
 *
 * The calm path's rules: one main button; nothing moves on before the person; no
 * numbers and no levels in their view.
 */
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { lineOf } from "@/components/cast/voice";
import { GameScene } from "@/components/coins/Coin";
import { GAMES, isGameSlug } from "@/components/coins/games";
import {
  BackPill,
  BigButton,
  Foot,
  Notice,
  Panel,
  Screen,
  SkyHeader,
  Speech,
  Steps,
} from "@/components/glass";
import { BackButton, WayBack } from "@/components/me/WayBack";
import { Listen, Moment } from "@/components/moments/Moment";
import { api } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { type ExerciseCard, localized } from "@/lib/exercises/catalogue";
import { useReportsRead } from "@/lib/exercises/useReportsRead";
import { useStoryOrNull } from "@/lib/story";
import { gameContext } from "@/story/walk";
import { FreeGame } from "./FreeGame";

export function ExercisePlay({
  slug,
  version,
  level,
  backHref,
}: {
  slug: string;
  /** The version a program pinned; the latest published one when absent. */
  version?: string | null;
  /** A carer's starting level; the person's own when absent. */
  level?: number | null;
  /** Where Back and Done lead whoever came straight here, by a link of their own. */
  backHref: string;
}) {
  const t = useTranslations("training.play");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const readReports = useReportsRead();
  const [phase, setPhase] = useState<"ready" | "context" | "playing" | "done">(
    "ready"
  );
  const tStory = useTranslations("story.games");
  const story = useStoryOrNull();
  const context = story && gameContext(story.story, slug);
  const [round, setRound] = useState(0);

  const detail = useQuery({
    queryKey: ["exercises", slug, version ?? "latest"],
    queryFn: () =>
      api.get<ExerciseCard>(
        version ? `exercises/${slug}/${version}` : `exercises/${slug}`
      ),
    staleTime: 5 * 60_000,
    retry: false,
  });

  if (detail.isPending)
    return (
      <Screen>
        <WayBack href={backHref} />
      </Screen>
    );
  // a failed refresh of a game already read is not worth a notice
  if (!detail.data)
    return (
      <Screen>
        <WayBack href={backHref} />
        <Notice kind="problem">{errorMessage(detail.error)}</Notice>
      </Screen>
    );

  const exercise = detail.data;
  const title = localized(exercise.title, locale) || exercise.slug;

  if (phase === "playing")
    return (
      <FreeGame
        key={round}
        card={exercise}
        level={level}
        onEnd={(summary) => {
          readReports();
          // "well done" is for a game that was played: one that was left, could not open
          // or stopped answering goes back to its page
          setPhase(typeof summary.level === "number" ? "done" : "ready");
        }}
      />
    );

  if (phase === "done")
    return (
      <Moment moment="done" title={t("doneTitle")} text={t("doneText")}>
        <BackButton href={backHref}>{t("done")}</BackButton>
        <BigButton
          kind="quiet"
          onClick={() => {
            setRound((r) => r + 1);
            setPhase("playing");
          }}
        >
          {t("again")}
        </BigButton>
      </Moment>
    );

  if (phase === "context" && story && context)
    return (
      <Moment
        key="context"
        moment="before"
        above={<BackPill onClick={() => setPhase("ready")} />}
        speech={{ who: story.teller, text: context.reason }}
        title={title}
        extra={
          context.stretch && (
            <Panel className="py-3">
              <p className="g-small m-0">{tStory("place", context.stretch)}</p>
            </Panel>
          )
        }
      >
        <BigButton kind="sun" icon="play" onClick={() => setPhase("playing")}>
          {tStory("begin")}
        </BigButton>
      </Moment>
    );

  return (
    <GamePage
      slug={slug}
      title={title}
      summary={localized(exercise.summary, locale)}
      backHref={backHref}
    >
      {exercise.base_url ? (
        <BigButton
          kind="sun"
          icon="play"
          onClick={() => setPhase(context ? "context" : "playing")}
        >
          {t("start")}
        </BigButton>
      ) : (
        <Notice>{t("notHere")}</Notice>
      )}
    </GamePage>
  );
}

function GamePage({
  slug,
  title,
  summary,
  backHref,
  children,
}: {
  slug: string;
  title: string;
  summary: string | null;
  backHref: string;
  children: React.ReactNode;
}) {
  const t = useTranslations("training.play");
  const tGames = useTranslations("app.games");
  const tArea = useTranslations("glass.area");
  const tCast = useTranslations("cast");
  const [now] = useState(() => new Date());
  // an exercise the look does not know: its own words, on the plain landscape
  if (!isGameSlug(slug))
    return (
      <Screen>
        <WayBack href={backHref} />
        <SkyHeader above={title} title={t("instructions")} />
        <Panel tone="strong">
          {summary && <p className="g-body m-0">{summary}</p>}
          <p className="g-small mt-3 mb-0">{t("calm")}</p>
        </Panel>
        <Foot>{children}</Foot>
      </Screen>
    );
  const { hue, host } = GAMES[slug];
  const line = lineOf("before", host, now);
  return (
    <Screen horizon={200}>
      <div className="g-game-scene relative -mx-4 -mt-5 overflow-hidden px-4 pt-5">
        <GameScene slug={slug} />
        <div className="relative">
          <WayBack href={backHref} />
        </div>
      </div>
      <Panel tone="strong" className="-mt-12">
        {/* what this page is comes first: under the game's name alone nobody could tell
            that it was the one to read before playing */}
        <h1 className="g-title m-0">{t("instructions")}</h1>
        <p className="g-small mt-1 mb-4 font-bold">
          {`${title} · ${tArea(slug)}`}
        </p>
        <Steps
          hue={hue}
          items={[
            tGames(`how.${slug}.a`),
            tGames(`how.${slug}.b`),
            tGames(`how.${slug}.c`),
          ]}
        />
        {/* the lunch has a bar that empties: "no clock" would not be true of it */}
        {slug !== "pranzo" && <p className="g-small mt-4 mb-0">{t("calm")}</p>}
      </Panel>
      <Speech who={host}>
        {tCast(line.key)} <Listen line={line.key} />
      </Speech>
      <Foot>{children}</Foot>
    </Screen>
  );
}
