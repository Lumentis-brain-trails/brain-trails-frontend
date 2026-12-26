"use client";

/**
 * Today (plan V6, sprint 3): one thing to do, one goal for the week.
 *
 * What it says is decided in `lib/today.ts`. With a program it is the program's session
 * of today, and nothing else asks to be played (gap L3); without one, the trail's games.
 * A clinic's patient also finds, under the session, what the clinic assigned. The
 * headband is a row at the foot of the session's card, there only when the account may
 * use it, and otherwise not mentioned unless the person can do something.
 *
 * How it is arranged (the phone app's `TodayScreen`, the same): the date and the
 * greeting on the sky with the bell at the top right; the land starting low, and whoever
 * comes along standing on it, whole, beside what they say in a balloon; the day's
 * session as one card that starts it when pressed (`SessionCard`); the week under it.
 * On a phone the page takes the height it has and shares the room that is left between
 * its parts (`AppScreen`'s `spread`), instead of leaving it all above the bar.
 * With a program the day is a page of the story (`StoryDay`): the companion says the
 * page's own line, and the card says where the walk goes. Where there is no story to
 * tell (an older backend) the day is the plain session.
 * Beside the bell, where the backend sends it, a backpack says the days played and opens
 * "Your backpack" (`components/pack`).
 * What is new (the clinic's message, the monthly round) is behind the bell
 * (`components/notices`), and the day tells the bell: a bell that watched the program
 * itself would ask for it again each time this page is redrawn.
 */
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import type { Pose } from "@/components/cast/figure";
import { NAME, type Who } from "@/components/cast/shapes";
import type { Moment as MomentName } from "@/components/cast/voice";
import { Medal } from "@/components/coins/CoinRow";
import { GameCoin } from "@/components/coins/GameCoin";
import {
  Bell,
  BigButton,
  GlassIcon,
  GoalDots,
  Notice,
  Panel,
  Saying,
  SectionTitle,
  Sheet,
  TextLink,
  WeekDots,
} from "@/components/glass";
import { Listen, useLine } from "@/components/moments/Moment";
import { AppScreen } from "@/components/shell/GlassShell";
import { OrgSwitch } from "@/components/shell/OrgSwitch";
import { Acceptance, useAsksAcceptance } from "@/components/clinic/Acceptance";
import { useIslandShortcut } from "@/components/island/useIslandDoor";
import { PackPill } from "@/components/pack/PackPill";
import { PageDrawing } from "@/components/story/PageDrawing";
import { AfterSession } from "@/components/therapy/AfterSession";
import { useFormatLocale } from "@/i18n/formatLocale";
import { aboutToday } from "@/lib/about";
import { useMyClinic } from "@/lib/clinic";
import type { MyEntitlements } from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";
import { localized, useExercises } from "@/lib/exercises/catalogue";
import { useExerciseRounds } from "@/lib/exercises/rounds";
import { useFeature } from "@/lib/features";
import { formatDay } from "@/lib/format";
import { useHeadbandHere } from "@/lib/headband";
import { useCompanion, useMe } from "@/lib/me";
import { useProgress } from "@/lib/progress";
import {
  type MyProgram,
  useTrainingScreens,
  useTrainingView,
} from "@/lib/programs";
import { useGamesDone } from "@/lib/sessionPlace";
import { type PackSent, packShown } from "@/lib/streak";
import { type StoryView, useStory, useStoryOpening } from "@/lib/story";
import {
  type BandOffer,
  type Goal,
  latestMessage,
  programToday,
  trailToday,
} from "@/lib/today";
import { useWelcome } from "@/lib/welcome";
import { isPrototype } from "@/prototypes";
import { futureGameAt, storyLocale, tasksFor } from "@/story";
import { Assigned, useAssigned } from "./Assigned";
import { SessionCard } from "./SessionCard";
import { useMoved } from "./useMoved";
import { useWeekDays } from "./week";

const PART = (hour: number) =>
  hour < 5 ? "evening" : hour < 13 ? "morning" : hour < 18 ? "day" : "evening";

/**
 * From this many letters a sentence is said in the smaller size, so that the balloon
 * stays beside the figure: the characters' own lines are shorter, what they tell about
 * the app is longer.
 */
const LONG_SENTENCE = 90;

export function Today() {
  const t = useTranslations("app.today");
  const tGames = useTranslations("app.games");
  const errorMessage = useErrorMessage();
  const screens = useTrainingScreens();
  const view = useTrainingView(screens === true);
  const games = useFeature("exercises");
  const router = useRouter();
  const welcome = useWelcome();
  const clinic = useMyClinic().data;
  const acceptance = useAsksAcceptance(clinic);
  useEffect(() => {
    if (welcome === "first") router.replace("/welcome");
  }, [router, welcome]);

  if (screens === null || welcome === null || welcome === "first")
    return <AppScreen label={t("title")}>{null}</AppScreen>;
  if (clinic && acceptance.asks)
    return <Acceptance clinic={clinic} onLater={acceptance.later} />;
  // a patient where the Free and Pro screens are off: what the clinic gave, no games
  if (!screens)
    return (
      <Page>
        {games ? <TrailDay /> : <Notice>{tGames("closed")}</Notice>}
        <Assigned />
      </Page>
    );
  if (view.kind === "loading")
    return (
      <AppScreen label={t("title")}>
        <p role="status" className="sr-only">
          {t("loading")}
        </p>
      </AppScreen>
    );
  if (view.kind === "error")
    return (
      <Page>
        <Notice kind="problem" title={t("failed")}>
          {errorMessage(view.error)}
        </Notice>
        <Assigned />
      </Page>
    );
  if (view.kind === "program")
    return <ProgramDay program={view.program} plan={view.entitlements} />;
  return (
    <Page plan={view.entitlements}>
      {view.kind === "waiting" && <Notice>{t("waiting")}</Notice>}
      <TrailDay />
      <Assigned />
      {view.kind === "free" && <StoryComes />}
    </Page>
  );
}

/**
 * For a Free person, one quiet line: the story comes with a program. It informs and asks
 * for nothing: no button, no price, nothing to press.
 */
function StoryComes() {
  const t = useTranslations("story.today");
  // the story is whoever comes along's: with everybody, it is Frank who tells it
  const companion = useCompanion();
  return (
    <Panel className="py-3">
      <p className="g-small m-0 text-center">
        {t("withProgram", { name: NAME[companion] })}
      </p>
    </Panel>
  );
}

/**
 * The head of the day, whoever keeps the person company, and the day under them.
 *
 * `plan` and `news` are handed down by the day: this page is taken away while the plan
 * or the program is asked for, so asking for either from here would ask again each time
 * it comes back.
 */
function Page({
  moment = "hello",
  pose = "wave",
  news = false,
  plan,
  backpack,
  says,
  figure,
  children,
}: {
  moment?: MomentName;
  pose?: Pose;
  /** Something new is behind the bell. */
  news?: boolean;
  /** The person's plan, where plans are on: what they may be told about the app. */
  plan?: MyEntitlements;
  /**
   * The backpack as the backend sends it, handed down like `news`: drawn beside the
   * bell. Absent, or with no pack, nothing is drawn.
   */
  backpack?: PackSent | null;
  /**
   * What is said today instead of one of the cast's lines, and by whom: the story's own
   * sentence for the day (the page's hint, the brambles, the pace).
   */
  says?: { who: Who; text: string };
  /** How tall whoever speaks stands: a little smaller on a day with more to read. */
  figure?: number;
  children: React.ReactNode;
}) {
  const t = useTranslations("app.today");
  const tCast = useTranslations("cast");
  const tAbout = useTranslations("app.about");
  const tNotices = useTranslations("app.notices");
  const locale = useLocale();
  const line = useLine(moment);
  const [now] = useState(() => new Date());
  const me = useMe().data;
  const pack = packShown(backpack);
  const date = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
  // on the days for it, whoever comes along tells something about the app itself
  // instead of their own line; only when greeting, never over a "well done" or a day
  // of rest
  const about =
    !says && moment === "hello" && me && plan?.enabled
      ? aboutToday(
          {
            tier: plan.tier,
            patient: me.shell === "client" || me.is_client === true,
            trial: plan.trial_available,
          },
          now
        )
      : null;
  const said = says?.text ?? (about ? tAbout(about) : tCast(line.key));
  const greeting = t(`hello.${PART(now.getHours())}`);
  return (
    // a wide sky with the greeting and the bell at its top, the land starting low, and
    // whoever comes along standing on it beside what they say
    <AppScreen
      spread
      className="g-fit"
      horizon={300}
      sun={{ x: 0.8, y: 0.55, r: 62 }}
      label={t("title")}
    >
      {/* on a wide window the same switch stands at the foot of the places */}
      <div className="g-narrow empty:hidden">
        <OrgSwitch />
      </div>
      <header className="g-today-head g-on-sky">
        <div
          className="g-today-words"
          // The pack takes its width from the greeting, and Today may not grow taller
          // for it: beside a pack the greeting is drawn as small as its one line asks.
          data-pack={pack ? "" : undefined}
          style={{ "--letters": greeting.length } as React.CSSProperties}
        >
          <p className="g-small m-0 font-bold">
            <span className="inline-block first-letter:uppercase">{date}</span>
          </p>
          <h1 className="g-title m-0">{greeting}</h1>
        </div>
        {pack && <PackPill shown={pack} />}
        <Bell
          href="/notices"
          label={tNotices("title")}
          news={news ? tNotices("news") : undefined}
        />
      </header>
      <Saying
        who={says?.who ?? line.who}
        pose={pose}
        size={figure}
        small={said.length > LONG_SENTENCE}
      >
        {said} {!about && !says && <Listen line={line.key} />}
      </Saying>
      {children}
    </AppScreen>
  );
}

function ProgramDay({
  program,
  plan,
}: {
  program: MyProgram;
  plan: MyEntitlements;
}) {
  const t = useTranslations("app.today");
  const locale = useLocale();
  const dates = useFormatLocale();
  const [now] = useState(() => new Date());
  // a session interrupted today goes on from where it was
  const today = programToday(program, now, useGamesDone(program, now));
  // the monthly round does not decide what Today shows: asking for it here is safe
  const going = useProgress().data;
  const round = going?.check?.due === true;
  const backpack = going?.picture?.pack;
  const news = round || latestMessage(program.messages, now) !== null;
  // with something of the clinic's under it, the card leaves the names under its coins
  // out, as at the head of the path: the page has more to show
  const more = useAssigned().length > 0;
  const moved = useMoved(today.kind === "session" ? today.slots : []);
  const story = useStory();
  const opening = useStoryOpening();
  const router = useRouter();
  useEffect(() => {
    if (opening === "first") router.replace("/path/opening");
  }, [opening, router]);
  const after = (
    <>
      <AfterSession />
      <Assigned />
    </>
  );

  // one day is drawn, not one and then another; the first time with a program, the
  // story's opening comes before it (`opening` above leads there)
  if (story.kind === "loading" || opening === "first")
    return <AppScreen label={t("title")}>{null}</AppScreen>;

  if (story.kind === "story" && today.kind === "session")
    return (
      <StoryDay
        view={story}
        today={today}
        news={news}
        plan={plan}
        backpack={backpack}
        more={more}
      >
        <Week goal={today.goal} />
        {after}
      </StoryDay>
    );

  if (today.kind === "session")
    return (
      <Page news={news} plan={plan} backpack={backpack}>
        <SessionCard
          compact={more}
          title={t("session")}
          note={t("minutes", { minutes: today.minutes })}
          label={t(today.resumed ? "goOn" : "start")}
          moved={today.resumed ? t("resume") : moved}
          games={today.slots.map((slot, i) => ({
            slug: slot.exercise,
            title: localized(slot.title, locale) || slot.exercise,
            state: today.states[i],
          }))}
          foot={today.band !== null ? <Band offer={today.band} /> : undefined}
        />
        <Week goal={today.goal} />
        {after}
      </Page>
    );

  if (today.kind === "done" || today.kind === "week_done")
    return (
      <Page
        moment={today.kind === "done" ? "done" : "week_done"}
        pose="celebrate"
        news={news}
        plan={plan}
        backpack={backpack}
        // the page of the day and one more session have the room
        figure={story.kind === "story" ? 120 : undefined}
      >
        {story.kind === "story" ? (
          <StoryDone view={story} kind={today.kind} />
        ) : (
          <DoneCard
            title={t(`${today.kind}.title`)}
            text={t(`${today.kind}.text`)}
          />
        )}
        <Week goal={today.goal} />
        <Panel className="flex flex-col gap-2.5">
          <BigButton kind="quiet" href="/today/session">
            {t("more")}
          </BigButton>
          {today.band !== null && <Band offer={today.band} />}
          <BigButton kind="quiet" icon="games" href="/exercises">
            {t("anyGame")}
          </BigButton>
        </Panel>
        {after}
      </Page>
    );

  return (
    <Page
      moment="rest_day"
      pose="rest"
      news={news}
      plan={plan}
      backpack={backpack}
    >
      <Panel>
        <h2 className="g-heading m-0">
          {t(today.kind === "not_ready" ? "notReady" : `${today.kind}.title`)}
        </h2>
        <p className="g-body mt-1.5 mb-4">
          {today.kind === "upcoming"
            ? t("upcoming.text", { date: formatDay(today.startsOn, dates) })
            : t(today.kind === "rest" ? "rest.text" : "notReadyText")}
        </p>
        <BigButton kind="quiet" icon="games" href="/exercises">
          {t("anyGame")}
        </BigButton>
      </Panel>
      {after}
    </Page>
  );
}

type StoryNow = Extract<StoryView, { kind: "story" }>;

/**
 * The day's session as a page of the story: the companion says the page's own line, and
 * the card tells where the walk goes, which place of their life the page shows, and the
 * tasks met on the way, which are the games the program gives. Why each game is there is
 * one press away.
 *
 * A session that would turn no page now (the week's pages are turned) is said kindly
 * with when the next one opens, and is still there to play. Where the story has no page
 * written yet, the walk and the training go on.
 */
function StoryDay({
  view,
  today,
  news,
  plan,
  backpack,
  more,
  children,
}: {
  view: StoryNow;
  today: Extract<ReturnType<typeof programToday>, { kind: "session" }>;
  news: boolean;
  plan: MyEntitlements;
  backpack?: PackSent | null;
  /** Something of the clinic's stands under the card, which is then the short one. */
  more: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations("app.today");
  const tStory = useTranslations("story.today");
  const locale = useLocale();
  const { story, progress, teller } = view;
  const turns = progress.pace.turnsPage;
  const page = turns ? progress.here.content : null;
  const planned = today.slots.map((slot, i) => ({
    slug: slot.exercise,
    title: localized(slot.title, locale) || slot.exercise,
    state: today.states[i],
  }));
  // The page's own game, where it is still a first try-out: the session opens with it, so
  // it stands first among the day's games, as the page tells it.
  const own = page ? futureGameAt(progress.here.page) : null;
  const trial = own && isPrototype(own.slug) ? own : null;
  const games = trial
    ? [
        // passed by hand before the first game, so before anything was interrupted
        {
          slug: trial.slug,
          title: trial.title[storyLocale(locale)],
          state: today.resumed ? ("done" as const) : ("next" as const),
        },
        ...planned.map((game) =>
          today.resumed ? game : { ...game, state: "ready" as const }
        ),
      ]
    : planned;
  const moved = useMoved(today.slots);
  const [why, setWhy] = useState(false);
  // the brambles on the day somebody comes back, the page's own line, or why no page
  // turns now; without a written page, that the walk goes on
  const text = !turns
    ? progress.pace.waitsFor === "monday"
      ? story.words.nextWeek
      : story.words.tomorrow
    : progress.pause.brambles
      ? story.words.brambles
      : (page?.hint ??
        (progress.allWalked ? story.words.allWalked : story.words.continues));
  const walk = page && { from: page.stretch.from, to: page.stretch.to };
  const band = today.band !== null && <Band offer={today.band} />;
  return (
    // the page's card says more than a plain session's: the figure gives it the room
    <Page
      news={news}
      plan={plan}
      backpack={backpack}
      says={{ who: teller, text }}
      figure={156}
    >
      <SessionCard
        compact={more}
        above={
          page
            ? tStory("page", {
                page: progress.here.pageInNotebook,
                place: page.place,
                year: page.year,
              })
            : undefined
        }
        title={walk ? tStory("walk", walk) : t("session")}
        // how long it takes is said when the session opens: here the page has the room
        note={page ? undefined : t("minutes", { minutes: today.minutes })}
        label={t(today.resumed ? "goOn" : "start")}
        moved={today.resumed ? t("resume") : moved}
        games={games}
        foot={
          page || band ? (
            <>
              {page && (
                <button
                  type="button"
                  className="g-band pressable w-full text-left"
                  onClick={() => setWhy(true)}
                >
                  <b className="g-body min-w-0 flex-1">{tStory("why")}</b>
                  <GlassIcon name="next" size={22} className="g-band-next" />
                </button>
              )}
              {page && band && <hr className="g-rule" />}
              {band}
            </>
          ) : undefined
        }
      />
      {children}
      {why && page && walk && (
        <Sheet title={tStory("whyTitle", walk)} onClose={() => setWhy(false)}>
          <Tasks view={view} games={planned} own={own} />
        </Sheet>
      )}
    </Page>
  );
}

/**
 * Why each of the day's games is on the walk: the page's own reason where it planned the
 * game, else the story's reason for it; a game the story has never met is named and
 * nothing is made up for it. The page's own game comes first where it can be tried; one
 * that cannot yet is a line above them.
 */
function Tasks({
  view,
  games,
  own,
}: {
  view: StoryNow;
  /** The games the program gives. */
  games: readonly { slug: string; title: string }[];
  /** The page's own game in the design, where the catalogue does not have it yet. */
  own: ReturnType<typeof futureGameAt>;
}) {
  const t = useTranslations("story.today");
  const locale = storyLocale(useLocale());
  const { here } = view.progress;
  const trial = own && isPrototype(own.slug) ? own : null;
  const tasks: {
    slug: string;
    title: string;
    reason: string | null;
    note?: string;
  }[] = tasksFor(
    view.story,
    here.content,
    games.map((game) => game.slug)
  ).map((task, i) => ({ ...task, title: games[i].title }));
  if (trial)
    tasks.unshift({
      slug: trial.slug,
      title: trial.title[locale],
      reason: trial.what[locale],
      note: t("trial"),
    });
  return (
    <>
      {own && !trial && (
        <p className="g-small mt-0 mb-3.5">
          {t("ownGame", { title: own.title[locale] })}
        </p>
      )}
      <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
        {tasks.map((task, i) => (
          <li key={`${task.slug}-${i}`} className="flex items-start gap-3">
            <GameCoin slug={task.slug} size={48} />
            <div className="min-w-0 flex-1">
              <b className="g-body block">{task.title}</b>
              {task.note && <b className="g-small block">{task.note}</b>}
              {task.reason && <p className="g-small m-0">{task.reason}</p>}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * The day done, as the story tells it: the page coloured today in the medal's place, and
 * when the next one opens. The page opens from here, by its drawing or by the row under
 * it, as it does from the notebook. A page that can still turn (the week's sessions are
 * done and its pages are not) is offered, never asked for.
 */
function StoryDone({
  view,
  kind,
}: {
  view: StoryNow;
  kind: "done" | "week_done";
}) {
  const t = useTranslations("app.today");
  const tStory = useTranslations("story.today");
  const tPage = useTranslations("story.page");
  const tPath = useTranslations("story.path");
  const waits = view.progress.pace.waitsFor;
  const position = view.progress.turnedToday;
  const turned = position?.content;
  const href = `/path/page/${position?.page}`;
  return (
    <DoneCard
      title={t(`${kind}.title`)}
      text={
        waits === null
          ? tStory("oneMore")
          : tPath(waits === "monday" ? "waitMonday" : "waitTomorrow")
      }
      picture={
        turned && (
          // the row under it is the link the keyboard stops at
          <Link href={href} tabIndex={-1} className="pressable flex-none">
            <PageDrawing
              drawing={turned.drawing}
              parts={3}
              label={tPage("drawnColour", { place: turned.place })}
              className="w-[128px]"
            />
          </Link>
        )
      }
      foot={
        turned && (
          <Link href={href} className="g-band pressable">
            <b className="g-body min-w-0 flex-1">{tStory("open")}</b>
            <GlassIcon name="next" size={22} className="g-band-next" />
          </Link>
        )
      }
    />
  );
}

/** The golden stamp of a finished day, and what it says. */
function DoneCard({
  title,
  text,
  picture,
  foot,
  children,
}: {
  title: string;
  text: string;
  /** Instead of the stamp: the page of the notebook coloured today. */
  picture?: React.ReactNode;
  /** A row under the words: the way to that page. */
  foot?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <Panel className="flex items-center gap-4">
      {picture || <Medal size={84} />}
      <div className="min-w-0 flex-1">
        <h2 className="g-heading m-0">{title}</h2>
        <span className="g-small">{text}</span>
        {foot}
        {children}
      </div>
    </Panel>
  );
}

/** Without a program: the trail's games of today, and the week's days. */
function TrailDay() {
  const t = useTranslations("app.today");
  const errorMessage = useErrorMessage();
  const locale = useLocale();
  const [now] = useState(() => new Date());
  const cards = useExercises();
  const kept = useExerciseRounds();
  const rounds = kept.data ?? [];
  const days = useWeekDays(rounds, now);
  // asking again may have failed (no connection): what is known is still shown
  if (cards.isError && !cards.data)
    return <Notice kind="problem">{errorMessage(cards.error)}</Notice>;
  if (!cards.data || (kept.isPending && !kept.data)) return null;
  const { games, done, next } = trailToday(cards.data, rounds, now);
  if (games.length === 0)
    return <Notice title={t("notReady")}>{t("notReadyText")}</Notice>;
  return (
    <>
      {next ? (
        <SessionCard
          title={t("games")}
          label={t(done.size > 0 ? "goOn" : "play")}
          games={games.map((card) => ({
            slug: card.slug,
            title: localized(card.title, locale) || card.slug,
            state: done.has(card.slug)
              ? "done"
              : card.slug === next.slug
                ? "next"
                : "ready",
          }))}
        />
      ) : (
        <DoneCard title={t("done.title")} text={t("done.text")}>
          <div className="mt-1">
            <TextLink href="/exercises">{t("anyGame")}</TextLink>
          </div>
        </DoneCard>
      )}
      <Panel as="section" className="flex flex-col gap-2 py-3.5">
        <SectionTitle>{t("week")}</SectionTitle>
        <WeekDots label={t("week")} days={days} />
      </Panel>
    </>
  );
}

function Week({ goal }: { goal: Goal }) {
  const t = useTranslations("app.today");
  const landscape = useIslandShortcut();
  const note = t("sessions", { done: goal.done, total: goal.total });
  // with the way to the landscape beside it, the week is its name over its dots, and
  // its words are said to whoever listens (the phone app's Today is the same)
  if (landscape)
    return (
      <div className="flex gap-3">
        {goal.total > 0 && (
          <Panel
            className="flex min-w-0 flex-1 flex-col gap-1.5 py-3"
            role="group"
            aria-label={`${t("week")}, ${note}`}
          >
            <b className="g-body">{t("week")}</b>
            <GoalDots
              bare
              title={t("week")}
              done={Math.min(goal.done, goal.total)}
              total={goal.total}
            />
          </Panel>
        )}
        <LandscapeShortcut />
      </div>
    );
  if (goal.total === 0) return null;
  return (
    // one line and its dots: no taller than it needs to be
    <Panel className="py-3">
      <GoalDots
        title={t("week")}
        done={Math.min(goal.done, goal.total)}
        total={goal.total}
        note={note}
      />
    </Panel>
  );
}

/** The way to one's own landscape, on the first page for whoever may have one (Premium). */
function LandscapeShortcut() {
  const t = useTranslations("island");
  return (
    <Panel
      as={Link}
      href="/island"
      className="pressable flex min-w-0 flex-1 flex-col gap-1.5 py-3 no-underline"
    >
      <GlassIcon name="landscape" size={40} />
      <b className="g-body">{t("title")}</b>
    </Panel>
  );
}

/**
 * The headband, at the foot of the day's session card: a second way to start it, with
 * what it adds in a few words, or the one thing the person can do to have it. Each is
 * the same row: its mark on a round, the words, and an arrow when pressing leads
 * somewhere. Nothing at all when it is not theirs to use (the card then has no foot).
 *
 * The web's own rule (gap L12): on a device that cannot reach a headband there is
 * nothing to press, and the row says from where one connects. The phone app, which
 * always can, shows nothing there.
 */
function Band({ offer }: { offer: Exclude<BandOffer, null> }) {
  const t = useTranslations("app.today.band");
  const here = useHeadbandHere();
  const id = useId();
  const mark = (
    <span className="g-band-mark" aria-hidden>
      <GlassIcon name="headband" />
    </span>
  );
  if (!here)
    return (
      <p className="g-band g-small m-0">
        {mark}
        <span className="min-w-0 flex-1">{t("elsewhere")}</span>
      </p>
    );
  if (offer === "offered")
    return (
      <Link
        href="/today/session?headband=1"
        aria-label={t("offer")}
        aria-describedby={id}
        className="g-band pressable"
      >
        {mark}
        <span className="min-w-0 flex-1">
          <b className="g-body block">{t("offer")}</b>
          <span id={id} className="g-small block">
            {t("longer")}
          </span>
        </span>
        <GlassIcon name="next" size={22} className="g-band-next" />
      </Link>
    );
  return (
    <Link
      href={offer === "profile_required" ? "/account/data" : "/account/clinic"}
      className="g-band pressable"
    >
      {mark}
      <span className="g-small min-w-0 flex-1">
        {t(offer)} <b className="g-band-fix">{t(`${offer}_fix`)}</b>
      </span>
      <GlassIcon name="next" size={22} className="g-band-next" />
    </Link>
  );
}
