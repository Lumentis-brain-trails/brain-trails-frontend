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
 * phone. Everything stands where the phone app's `PathScreen` has it: the clinic's name
 * above the title, what the clinic asks for in the week's panel, and nothing at all while
 * the program is being asked for, so that one page is drawn and never one then another.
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
import { useStory, useStoryOpening } from "@/lib/story";
import {
  exerciseHref,
  localized,
  useExercises,
} from "@/lib/exercises/catalogue";
import { useExerciseRounds } from "@/lib/exercises/rounds";
import { formatDay } from "@/lib/format";
import { type Stage, stages } from "@/lib/path";
import { useGamesDone } from "@/lib/sessionPlace";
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
  // whoever comes here first, by a link of their own, reads the story's opening first too
  const opening = useStoryOpening() === "first";
  useEffect(() => {
    if (opening && !none) router.replace("/path/opening");
  }, [opening, none, router]);
  const cards = useExercises(on === true);
  const rounds = useExerciseRounds(on === true);
  const program = view.kind === "program" ? view.program : null;
  if (none) return null;
  if (opening) return <AppScreen label={t("title")}>{null}</AppScreen>;
  if (program && story.kind === "story")
    return <StoryPath view={story} program={program} />;
  // one path is drawn, not one and then another
  if (
    on === null ||
    view.kind === "loading" ||
    (program && story.kind === "loading")
  )
    return <AppScreen label={t("title")}>{null}</AppScreen>;
  // asking again for something already known and failing is not worth a notice
  const failed =
    view.kind === "error"
      ? view.error
      : ((cards.data ? null : cards.error) ??
        (rounds.data ? null : rounds.error));
  return (
    <AppScreen horizon={190} className="g-fit">
      <SkyHeader
        above={program?.organisation ?? undefined}
        title={t("title")}
        below={t("intro")}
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
 * it is on Today, and starts from here too.
 */
function TodayOnPath({ program }: { program: MyProgram }) {
  const t = useTranslations("app.today");
  const locale = useLocale();
  const [now] = useState(() => new Date());
  const today = programToday(program, now, useGamesDone(program, now));
  if (today.kind !== "session") return null;
  return (
    <SessionCard
      title={t("session")}
      note={t("minutes", { minutes: today.minutes })}
      label={t(today.resumed ? "goOn" : "start")}
      moved={today.resumed ? t("resume") : undefined}
      games={today.slots.map((slot, i) => ({
        slug: slot.exercise,
        title: localized(slot.title, locale) || slot.exercise,
        state: today.states[i],
      }))}
    />
  );
}

/** Which week of the program this is, its rhythm, and what the clinic asks for. */
function Where({ program }: { program: MyProgram }) {
  const t = useTranslations("app.path");
  const locale = useFormatLocale();
  if (program.stage === "upcoming")
    return (
      <Notice>
        {t("upcoming", { date: formatDay(program.starts_on, locale) })}
      </Notice>
    );
  const { due, done } = program.rhythm;
  const asked = program.targets?.sessions_per_week ?? null;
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
      {program.organisation && asked !== null && asked > 0 && (
        <p className="g-body mt-2 mb-0">
          {t("asked", { name: program.organisation, times: asked })}
        </p>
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
