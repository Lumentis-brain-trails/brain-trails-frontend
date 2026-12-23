"use client";

/**
 * Today (plan V6, sprint 3): one thing to do, one goal for the week, one button.
 *
 * What it says is decided in `lib/today.ts`. With a program it is the program's session
 * of today, and nothing else asks to be played (gap L3); without one, the trail's games.
 * A clinic's patient also finds their carer's last message and, under the session, what
 * the clinic assigned. The headband is a second and quieter choice, there only when the
 * account may use it, and otherwise not mentioned unless the person can do something.
 */
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Character } from "@/components/cast/Character";
import type { Pose } from "@/components/cast/figure";
import type { Moment as MomentName } from "@/components/cast/voice";
import { Medal } from "@/components/coins/CoinRow";
import {
  BigButton,
  Foot,
  GoalDots,
  Initials,
  Notice,
  Panel,
  Pill,
  SectionTitle,
  SkyHeader,
  Speech,
  TextLink,
  WeekDots,
} from "@/components/glass";
import { GameRow } from "@/components/moments/GameRow";
import { Listen, useLine } from "@/components/moments/Moment";
import { AppScreen } from "@/components/shell/GlassShell";
import { OrgSwitch } from "@/components/shell/OrgSwitch";
import { Acceptance, useAsksAcceptance } from "@/components/clinic/Acceptance";
import { AfterSession } from "@/components/therapy/AfterSession";
import { useFormatLocale } from "@/i18n/formatLocale";
import { useMyClinic } from "@/lib/clinic";
import { useErrorMessage } from "@/lib/errorMessage";
import { localized, useExercises } from "@/lib/exercises/catalogue";
import { useExerciseRounds } from "@/lib/exercises/rounds";
import { useFeature } from "@/lib/features";
import { formatDate } from "@/lib/format";
import { useHeadbandHere } from "@/lib/headband";
import { useMyMessages } from "@/lib/messages";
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
import { Assigned } from "./Assigned";
import { useWeekDays } from "./week";

const PART = (hour: number) =>
  hour < 5 ? "evening" : hour < 13 ? "morning" : hour < 18 ? "day" : "evening";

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
  if (view.kind === "program") return <ProgramDay program={view.program} />;
  return (
    <Page>
      {view.kind === "waiting" && <Notice>{t("waiting")}</Notice>}
      <TrailDay />
      <Assigned />
    </Page>
  );
}

/** The header, whoever keeps the person company, and the day under them. */
function Page({
  moment = "hello",
  pose = "wave",
  children,
}: {
  moment?: MomentName;
  pose?: Pose;
  children: React.ReactNode;
}) {
  const t = useTranslations("app.today");
  const tCast = useTranslations("cast");
  const locale = useLocale();
  const line = useLine(moment);
  const [now] = useState(() => new Date());
  const messages = useMyMessages().data;
  const date = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
  return (
    <AppScreen horizon={290} label={t("title")}>
      {/* on a wide window the same switch stands at the foot of the places */}
      <div className="g-narrow empty:hidden">
        <OrgSwitch />
      </div>
      <SkyHeader
        above={
          <span className="inline-block first-letter:uppercase">{date}</span>
        }
        title={t(`hello.${PART(now.getHours())}`)}
        action={
          messages?.enabled && (
            <Pill icon="messages" href="/messages">
              {t("messages")}
            </Pill>
          )
        }
        figure={<Character who={line.who} pose={pose} size={200} />}
        height={204}
      />
      <Speech who={line.who}>
        {tCast(line.key)} <Listen line={line.key} />
      </Speech>
      {children}
    </AppScreen>
  );
}

function ProgramDay({ program }: { program: MyProgram }) {
  const t = useTranslations("app.today");
  const locale = useLocale();
  const dates = useFormatLocale();
  const [now] = useState(() => new Date());
  const today = programToday(program, now);
  const after = (
    <>
      <CarerMessage program={program} now={now} />
      <AfterSession />
      <Assigned />
    </>
  );

  if (today.kind === "session")
    return (
      <Page>
        <Panel as="section" className="g-today flex flex-col gap-4">
          <SectionTitle note={t("minutes", { minutes: today.minutes })}>
            {t("session")}
          </SectionTitle>
          <Games
            games={today.slots.map((slot, i) => ({
              slug: slot.exercise,
              title: localized(slot.title, locale) || slot.exercise,
              state: i === 0 ? "next" : "ready",
            }))}
          />
          <Foot>
            <BigButton icon="play" href="/today/session">
              {t("start")}
            </BigButton>
          </Foot>
          <Band offer={today.band} />
        </Panel>
        <Week goal={today.goal} />
        {after}
      </Page>
    );

  if (today.kind === "done" || today.kind === "week_done")
    return (
      <Page
        moment={today.kind === "done" ? "done" : "week_done"}
        pose="celebrate"
      >
        <Panel className="flex items-center gap-4">
          <Medal size={84} />
          <div className="min-w-0">
            <h2 className="g-heading m-0">{t(`${today.kind}.title`)}</h2>
            <span className="g-small">{t(`${today.kind}.text`)}</span>
          </div>
        </Panel>
        <Week goal={today.goal} />
        <Panel className="flex flex-col items-center gap-1 text-center">
          <TextLink href="/today/session">{t("more")}</TextLink>
          <TextLink href="/exercises">{t("anyGame")}</TextLink>
        </Panel>
        {after}
      </Page>
    );

  return (
    <Page moment="rest_day" pose="rest">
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
  if (cards.isError)
    return <Notice kind="problem">{errorMessage(cards.error)}</Notice>;
  if (!cards.data || kept.isPending) return null;
  const { games, done, next } = trailToday(cards.data, rounds, now);
  if (games.length === 0)
    return <Notice title={t("notReady")}>{t("notReadyText")}</Notice>;
  return (
    <>
      {next ? (
        <Panel as="section" className="g-today flex flex-col gap-4">
          <SectionTitle>{t("games")}</SectionTitle>
          <Games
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
          <Foot>
            <BigButton icon="play" href="/today/session">
              {t(done.size > 0 ? "goOn" : "play")}
            </BigButton>
          </Foot>
        </Panel>
      ) : (
        <Panel className="flex items-center gap-4">
          <Medal size={84} />
          <div className="min-w-0">
            <h2 className="g-heading m-0">{t("done.title")}</h2>
            <span className="g-small">{t("done.text")}</span>
            <div className="mt-1">
              <TextLink href="/exercises">{t("anyGame")}</TextLink>
            </div>
          </div>
        </Panel>
      )}
      <Panel as="section">
        <SectionTitle className="mb-3">{t("week")}</SectionTitle>
        <WeekDots label={t("week")} days={days} />
      </Panel>
    </>
  );
}

/** The day's games as coins, and their names in one line under them. */
function Games({
  games,
}: {
  games: React.ComponentProps<typeof GameRow>["games"];
}) {
  return (
    <div className="flex flex-col gap-2">
      <GameRow games={games} />
      <p className="g-small m-0 text-center" aria-hidden>
        {games.map((g) => g.title).join(" · ")}
      </p>
    </div>
  );
}

function Week({ goal }: { goal: Goal }) {
  const t = useTranslations("app.today");
  if (goal.total === 0) return null;
  return (
    <Panel>
      <GoalDots
        title={t("week")}
        done={Math.min(goal.done, goal.total)}
        total={goal.total}
        note={t("sessions", { done: goal.done, total: goal.total })}
      />
    </Panel>
  );
}

/** The headband, when it may be used or the person can make it so. */
function Band({ offer }: { offer: BandOffer }) {
  const t = useTranslations("app.today.band");
  const here = useHeadbandHere();
  if (offer === null) return null;
  // nothing to choose on a device that cannot reach a headband: why, and no button (L12)
  if (!here) return <p className="g-small m-0 text-center">{t("elsewhere")}</p>;
  if (offer === "offered")
    return (
      <div className="flex flex-col gap-1.5">
        <BigButton
          kind="quiet"
          icon="headband"
          href="/today/session?headband=1"
        >
          {t("offer")}
        </BigButton>
        <p className="g-small m-0 text-center">{t("longer")}</p>
      </div>
    );
  return (
    <p className="g-small m-0 text-center">
      {t(offer)}{" "}
      <TextLink
        href={
          offer === "profile_required" ? "/account/data" : "/account/clinic"
        }
      >
        {t(`${offer}_fix`)}
      </TextLink>
    </p>
  );
}

/** The carer's last message, for the days it is news; the thread keeps all of them. */
function CarerMessage({ program, now }: { program: MyProgram; now: Date }) {
  const t = useTranslations("app.today");
  const thread = useMyMessages().data;
  const message = latestMessage(program.messages, now);
  if (!message) return null;
  return (
    <Panel as="section" tone="strong" className="flex flex-col gap-2.5">
      <div className="flex items-center gap-3">
        <Initials name={message.organisation} size={48} />
        <h2 className="g-heading m-0 min-w-0">
          {t("message", { name: message.organisation })}
        </h2>
      </div>
      <p className="g-body m-0 whitespace-pre-line">{message.body}</p>
      {thread?.enabled && (
        <div>
          <TextLink href="/messages">{t("answer")}</TextLink>
        </div>
      )}
    </Panel>
  );
}
