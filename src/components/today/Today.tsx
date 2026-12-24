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
 * What is new (the clinic's message, the monthly round) is behind the bell
 * (`components/notices`), and the day tells the bell: a bell that watched the program
 * itself would ask for it again each time this page is redrawn.
 */
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import type { Pose } from "@/components/cast/figure";
import type { Moment as MomentName } from "@/components/cast/voice";
import { Medal } from "@/components/coins/CoinRow";
import {
  Bell,
  BigButton,
  GlassIcon,
  GoalDots,
  Notice,
  Panel,
  Saying,
  SectionTitle,
  TextLink,
  WeekDots,
} from "@/components/glass";
import { Listen, useLine } from "@/components/moments/Moment";
import { AppScreen } from "@/components/shell/GlassShell";
import { OrgSwitch } from "@/components/shell/OrgSwitch";
import { Acceptance, useAsksAcceptance } from "@/components/clinic/Acceptance";
import { AfterSession } from "@/components/therapy/AfterSession";
import { useFormatLocale } from "@/i18n/formatLocale";
import { aboutToday } from "@/lib/about";
import { useMyClinic } from "@/lib/clinic";
import type { MyEntitlements } from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";
import { localized, useExercises } from "@/lib/exercises/catalogue";
import { useExerciseRounds } from "@/lib/exercises/rounds";
import { useFeature } from "@/lib/features";
import { formatDate } from "@/lib/format";
import { useHeadbandHere } from "@/lib/headband";
import { useMe } from "@/lib/me";
import { useProgress } from "@/lib/progress";
import {
  type MyProgram,
  useTrainingScreens,
  useTrainingView,
} from "@/lib/programs";
import {
  type BandOffer,
  type Goal,
  latestMessage,
  programToday,
  trailToday,
} from "@/lib/today";
import { useWelcome } from "@/lib/welcome";
import { Assigned, useAssigned } from "./Assigned";
import { SessionCard } from "./SessionCard";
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
        {games && <TrailDay />}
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
      {/* under a notice the card is the short one: the page has more to show */}
      <TrailDay compact={view.kind === "waiting"} />
      <Assigned />
    </Page>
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
  children,
}: {
  moment?: MomentName;
  pose?: Pose;
  /** Something new is behind the bell. */
  news?: boolean;
  /** The person's plan, where plans are on: what they may be told about the app. */
  plan?: MyEntitlements;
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
  const date = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
  // on the days for it, whoever comes along tells something about the app itself
  // instead of their own line; only when greeting, never over a "well done" or a day
  // of rest
  const about =
    moment === "hello" && me && plan?.enabled
      ? aboutToday(
          {
            tier: plan.tier,
            patient: me.shell === "client" || me.is_client === true,
            trial: plan.trial_available,
          },
          now
        )
      : null;
  const said = about ? tAbout(about) : tCast(line.key);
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
        <div className="g-today-words">
          <p className="g-small m-0 font-bold">
            <span className="inline-block first-letter:uppercase">{date}</span>
          </p>
          <h1 className="g-title m-0">{t(`hello.${PART(now.getHours())}`)}</h1>
        </div>
        <Bell
          href="/notices"
          label={tNotices("title")}
          news={news ? tNotices("news") : undefined}
        />
      </header>
      <Saying who={line.who} pose={pose} small={said.length > LONG_SENTENCE}>
        {said} {!about && <Listen line={line.key} />}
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
  const today = programToday(program, now);
  // the monthly round does not decide what Today shows: asking for it here is safe
  const round = useProgress().data?.check?.due === true;
  const news = round || latestMessage(program.messages, now) !== null;
  // with something of the clinic's under it, the card leaves the names under its coins
  // out, as at the head of the path: the page has more to show
  const more = useAssigned().length > 0;
  const after = (
    <>
      <AfterSession />
      <Assigned />
    </>
  );

  if (today.kind === "session")
    return (
      <Page news={news} plan={plan}>
        <SessionCard
          compact={more}
          title={t("session")}
          note={t("minutes", { minutes: today.minutes })}
          label={t("start")}
          games={today.slots.map((slot, i) => ({
            slug: slot.exercise,
            title: localized(slot.title, locale) || slot.exercise,
            state: i === 0 ? "next" : "ready",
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
      >
        <DoneCard
          title={t(`${today.kind}.title`)}
          text={t(`${today.kind}.text`)}
        />
        <Week goal={today.goal} />
        <Panel className="flex flex-col items-center gap-1 text-center">
          <TextLink href="/today/session">{t("more")}</TextLink>
          <TextLink href="/exercises">{t("anyGame")}</TextLink>
        </Panel>
        {after}
      </Page>
    );

  return (
    <Page moment="rest_day" pose="rest" news={news} plan={plan}>
      <Panel>
        <h2 className="g-heading m-0">
          {t(today.kind === "not_ready" ? "notReady" : `${today.kind}.title`)}
        </h2>
        <p className="g-body mt-1.5 mb-4">
          {today.kind === "upcoming"
            ? t("upcoming.text", { date: formatDate(today.startsOn, dates) })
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

/** The golden stamp of a finished day, and what it says. */
function DoneCard({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <Panel className="flex items-center gap-4">
      <Medal size={84} />
      <div className="min-w-0">
        <h2 className="g-heading m-0">{title}</h2>
        <span className="g-small">{text}</span>
        {children}
      </div>
    </Panel>
  );
}

/** Without a program: the trail's games of today, and the week's days. */
function TrailDay({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("app.today");
  const errorMessage = useErrorMessage();
  const locale = useLocale();
  const [now] = useState(() => new Date());
  const cards = useExercises();
  const kept = useExerciseRounds();
  const rounds = kept.data ?? [];
  const days = useWeekDays(rounds, now);
  if (cards.isError)
    return <Notice kind="problem">{errorMessage(cards.error)}</Notice>;
  if (!cards.data || kept.isPending) return null;
  const { games, done, next } = trailToday(cards.data, rounds, now);
  if (games.length === 0)
    return <Notice title={t("notReady")}>{t("notReadyText")}</Notice>;
  return (
    <>
      {next ? (
        <SessionCard
          compact={compact}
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
  if (goal.total === 0) return null;
  return (
    // one line and its dots: no taller than it needs to be
    <Panel className="py-3">
      <GoalDots
        title={t("week")}
        done={Math.min(goal.done, goal.total)}
        total={goal.total}
        note={t("sessions", { done: goal.done, total: goal.total })}
      />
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
