"use client";

/**
 * The path (plan V6, guide 02 §3). For whoever has a program it is the story
 * (`StoryPath`): the valley's map and the notebook. What follows is the path from before
 * the story, shown while a clinic prepares a program and where the person's sessions
 * cannot be read: the stages, where I am, what comes next. Every stage holds its games
 * as coins, to play whenever the person likes: none is closed.
 *
 * The stages are the trail's own (`lib/path.ts`). With a carer's program the page also
 * says whose path it is, which week this is, and what the clinic asks for, in words. The
 * trail and today's session are never two goals: the week shown here is the program's,
 * and today's session stands at the head of the path, as the same card as on Today: it
 * is the next step on it, and starts from here too.
 *
 * The stages are rows in one panel, so the whole path is read without scrolling on a
 * phone (the phone app's `PathScreen`, the same). What the clinic asks for is said once,
 * under the title, where it also says whose path it is: written out in the week's panel
 * as well, under the clinic's name above the title, it took the page past a phone's
 * screen.
 */
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { GameCoin } from "@/components/coins/GameCoin";
import {
  GlassIcon,
  GoalDots,
  Notice,
  Panel,
  SkyHeader,
} from "@/components/glass";
import { AppScreen } from "@/components/shell/GlassShell";
import { SessionCard } from "@/components/today/SessionCard";
import { StoryPath } from "./StoryPath";
import { useFormatLocale } from "@/i18n/formatLocale";
import { useErrorMessage } from "@/lib/errorMessage";
import { useStory } from "@/lib/story";
import {
  exerciseHref,
  localized,
  useExercises,
} from "@/lib/exercises/catalogue";
import { useExerciseRounds } from "@/lib/exercises/rounds";
import { formatDate } from "@/lib/format";
import { type Stage, stages } from "@/lib/path";
import { programToday } from "@/lib/today";
import {
  type MyProgram,
  useTrainingScreens,
  useTrainingView,
} from "@/lib/programs";

export function Path() {
  const t = useTranslations("app.path");
  const errorMessage = useErrorMessage();
  const on = useTrainingScreens();
  const view = useTrainingView(on === true);
  const story = useStory();
  const router = useRouter();
  // Free has no path: an old link leads to Today, which has everything Free has
  const none = on === false || view.kind === "free";
  useEffect(() => {
    if (none) router.replace("/today");
  }, [none, router]);
  const cards = useExercises(on === true);
  const rounds = useExerciseRounds(on === true);
  const program = view.kind === "program" ? view.program : null;
  if (none) return null;
  if (program && story.kind === "story")
    return <StoryPath view={story} program={program} />;
  // one path is drawn, not one and then another
  if (program && story.kind === "loading")
    return <AppScreen label={t("title")}>{null}</AppScreen>;
  const failed =
    view.kind === "error" ? view.error : (cards.error ?? rounds.error);
  // whose path it is and what they ask for, in one sentence; else whose, and the path
  const asked = program ? askedOf(program) : null;
  return (
    <AppScreen horizon={190} className="g-fit">
      <SkyHeader
        above={asked === null ? program?.organisation : undefined}
        title={t("title")}
        below={
          asked === null
            ? t("intro")
            : t("asked", { name: asked.name, times: asked.times })
        }
      />
      {failed != null && <Notice kind="problem">{errorMessage(failed)}</Notice>}
      {view.kind === "waiting" && <Notice>{t("waiting")}</Notice>}
      {program && <TodayOnPath program={program} />}
      {program && <Where program={program} />}
      {cards.data && rounds.data && (
        // one panel, a line per stage: the whole path is in sight
        <Panel
          as="ol"
          tone="strong"
          pad={false}
          className="m-0 flex list-none flex-col gap-0.5 p-1.5"
        >
          {stages(cards.data, rounds.data).map((stage) => (
            <StageRow key={stage.stage} {...stage} />
          ))}
        </Panel>
      )}
    </AppScreen>
  );
}

/**
 * Today's session, at the head of the path: it is the next step on it, so it is here as
 * it is on Today, and starts from here too. Without the names under the coins: the
 * stages below need the room.
 */
function TodayOnPath({ program }: { program: MyProgram }) {
  const t = useTranslations("app.today");
  const locale = useLocale();
  const [now] = useState(() => new Date());
  const today = programToday(program, now);
  if (today.kind !== "session") return null;
  return (
    <SessionCard
      compact
      title={t("session")}
      note={t("minutes", { minutes: today.minutes })}
      label={t("start")}
      games={today.slots.map((slot, i) => ({
        slug: slot.exercise,
        title: localized(slot.title, locale) || slot.exercise,
        state: i === 0 ? "next" : "ready",
      }))}
    />
  );
}

/**
 * What the clinic asks for each week, when a clinic follows the path and set it: said
 * under the page's title.
 */
function askedOf(program: MyProgram): { name: string; times: number } | null {
  const times = program.targets?.sessions_per_week ?? null;
  if (program.stage === "upcoming" || !program.organisation) return null;
  return times !== null && times > 0
    ? { name: program.organisation, times }
    : null;
}

/** Which week of the program this is, and its rhythm. */
function Where({ program }: { program: MyProgram }) {
  const t = useTranslations("app.path");
  const locale = useFormatLocale();
  if (program.stage === "upcoming")
    return (
      <Notice>
        {t("upcoming", { date: formatDate(program.starts_on, locale) })}
      </Notice>
    );
  const { due, done } = program.rhythm;
  const week =
    program.week > program.weeks_total
      ? t("after")
      : t("week", { week: program.week, total: program.weeks_total });
  return (
    <Panel as="section" className="py-2.5">
      {due > 0 ? (
        // the week and its rhythm on one line: the path below keeps its room
        <GoalDots
          title={week}
          done={Math.min(done, due)}
          total={due}
          note={t("sessions", { done, total: due })}
        />
      ) : (
        <h2 className="g-heading m-0">{week}</h2>
      )}
    </Panel>
  );
}

function StageRow({ stage, state, games, played }: Stage) {
  const t = useTranslations("app.path");
  const tCoin = useTranslations("glass.coin");
  const locale = useLocale();
  const here = state === "here";
  return (
    <li className="g-stage" aria-current={here ? "step" : undefined}>
      <div className="min-w-0 flex-1">
        <p className="g-small m-0 flex items-center gap-1.5 font-bold">
          {state === "done" && <GlassIcon name="tick" size="1em" stroke={3} />}
          {`${t("stage", { stage })} · ${t(`state.${state}`)}`}
        </p>
        <h2 className="g-heading m-0">{t(`name.${stage}` as "name.1")}</h2>
      </div>
      <ul className="m-0 flex list-none gap-1 p-0">
        {games.map((card) => {
          const title = localized(card.title, locale) || card.slug;
          const done = played.has(card.slug);
          return (
            <li key={card.slug}>
              <Link
                href={exerciseHref(card.slug, { version: card.version })}
                className="g-focus pressable block rounded-full p-0.5 leading-[0]"
              >
                <GameCoin
                  slug={card.slug}
                  size={52}
                  state={done ? "done" : "ready"}
                  label={tCoin(done ? "done" : "ready", { title })}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </li>
  );
}
