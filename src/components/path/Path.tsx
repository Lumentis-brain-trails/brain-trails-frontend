"use client";

/**
 * The path (plan V6, guide 02 §3): the stages, where I am, what comes next. Every stage
 * holds its games as coins, to play whenever the person likes: none is closed.
 *
 * The stages are the trail's own (`lib/path.ts`). With a carer's program the page also
 * says whose path it is, which week this is, and what the clinic asks for, in words. The
 * trail and today's session are never two goals: the week shown here is the program's.
 */
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { GameCoin } from "@/components/coins/GameCoin";
import {
  GlassIcon,
  GoalDots,
  Notice,
  Panel,
  SkyHeader,
} from "@/components/glass";
import { AppScreen } from "@/components/shell/GlassShell";
import { useFormatLocale } from "@/i18n/formatLocale";
import { useErrorMessage } from "@/lib/errorMessage";
import {
  exerciseHref,
  localized,
  useExercises,
} from "@/lib/exercises/catalogue";
import { useExerciseRounds } from "@/lib/exercises/rounds";
import { formatDate } from "@/lib/format";
import { type Stage, stages } from "@/lib/path";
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
  const failed =
    view.kind === "error" ? view.error : (cards.error ?? rounds.error);
  return (
    <AppScreen horizon={210}>
      <SkyHeader
        above={program?.organisation}
        title={t("title")}
        below={t("intro")}
        height={110}
      />
      {failed != null && <Notice kind="problem">{errorMessage(failed)}</Notice>}
      {view.kind === "waiting" && <Notice>{t("waiting")}</Notice>}
      {program && <Where program={program} />}
      {cards.data && rounds.data && (
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {stages(cards.data, rounds.data).map((stage) => (
            <StagePanel key={stage.stage} {...stage} />
          ))}
        </ol>
      )}
    </AppScreen>
  );
}

/** Which week of the program this is, its rhythm, and what the clinic asks for. */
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
  const asked = program.targets?.sessions_per_week ?? null;
  return (
    <Panel as="section" className="flex flex-col gap-3">
      <h2 className="g-heading m-0">
        {program.week > program.weeks_total
          ? t("after")
          : t("week", { week: program.week, total: program.weeks_total })}
      </h2>
      {due > 0 && (
        <GoalDots
          title={t("rhythm")}
          done={Math.min(done, due)}
          total={due}
          note={t("sessions", { done, total: due })}
        />
      )}
      {program.organisation && asked !== null && asked > 0 && (
        <p className="g-body m-0">
          {t("asked", { name: program.organisation, times: asked })}
        </p>
      )}
    </Panel>
  );
}

function StagePanel({ stage, state, games, played }: Stage) {
  const t = useTranslations("app.path");
  const tCoin = useTranslations("glass.coin");
  const locale = useLocale();
  const here = state === "here";
  return (
    <Panel
      as="li"
      tone={here ? "sun" : state === "done" ? "leaf" : "glass"}
      aria-current={here ? "step" : undefined}
      className="flex flex-wrap items-center gap-x-4 gap-y-2"
    >
      <div className="min-w-0 flex-1 basis-40">
        <p className="g-small m-0 font-bold">{t("stage", { stage })}</p>
        <h2 className="g-title m-0 text-[1.35em] hyphens-auto [hyphenate-limit-chars:12_4_4]">
          {t(`name.${stage}` as "name.1")}
        </h2>
        <p className="g-small mt-1 mb-0 flex items-center gap-1.5">
          {state === "done" && (
            <GlassIcon name="tick" size="1.1em" stroke={3} />
          )}
          {t(`state.${state}`)}
        </p>
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
        {games.map((card) => {
          const title = localized(card.title, locale) || card.slug;
          const done = played.has(card.slug);
          return (
            <li key={card.slug}>
              <Link
                href={exerciseHref(card.slug, { version: card.version })}
                className="g-focus pressable block rounded-full leading-[0]"
              >
                <GameCoin
                  slug={card.slug}
                  size={82}
                  state={done ? "done" : "ready"}
                  label={tCoin(done ? "done" : "ready", { title })}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
