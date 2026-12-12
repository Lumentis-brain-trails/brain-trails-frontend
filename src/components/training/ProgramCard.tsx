"use client";

/**
 * The path, for Pro and for a clinic's patient (plan V5 C3, backend V5-0006): today's
 * session, this week's rhythm as circles, the weeks trained, a carer's latest message.
 *
 * Today's session starts in one tap (plan V5 M1, backend V5-0007): the card says what
 * it holds, in order, and its one large button opens `TodaySession`, which starts it
 * without a headband. After a session today the card says today is done: the week's next
 * session, which the backend already names, is offered and not asked for, as one more
 * is once the week's rhythm is done. Levels are said in words, never as numbers (ux.md
 * rule 6); a week with fewer sessions than asked is simply not full, never "missed".
 */
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useFormatLocale } from "@/i18n/formatLocale";
import { Card, buttonClass, cn } from "@/components/ui";
import { localized } from "@/lib/exercises/catalogue";
import { formatDate } from "@/lib/format";
import {
  type MyProgram,
  type ProgramSlot,
  rhythmCircles,
  sessionOffer,
  trainedToday,
} from "@/lib/programs";
import { BIG_BUTTON } from "./calm";

/** The last weeks drawn on the path; older ones are counted, not drawn. */
const PATH_SHOWN = 12;

type Base = "/exercises" | "/my/exercises";

/** Where today's session runs, in the shell the card is shown in. */
function todayHref(base: Base): "/today" | "/my/today" {
  return base === "/my/exercises" ? "/my/today" : "/today";
}

export function ProgramCard({
  program,
  base,
}: {
  program: MyProgram;
  /** Where exercises are played on their own in this shell: the app's, or a client's. */
  base: Base;
}) {
  const t = useTranslations("training.program");
  const locale = useLocale();
  const formatLocale = useFormatLocale();
  const message = program.messages[0];
  const title = localized(program.program_title, locale);
  const doneToday = trainedToday(program, new Date());
  // more is never refused, only not asked for: a quieter button than the day's own
  const oneMore = (
    <Link
      href={todayHref(base)}
      className={buttonClass("secondary", "lg", "h-14 w-full text-[18px]")}
    >
      {t("extra")}
    </Link>
  );

  return (
    <div className="flex flex-col gap-6">
      {message && (
        <Card className="p-7">
          <p className="type-eyebrow text-ink-3">
            {t("message", { organisation: message.organisation })}
          </p>
          <p className="mt-3 text-[20px] whitespace-pre-line">{message.body}</p>
        </Card>
      )}

      <Card className="flex flex-col gap-6 p-8">
        <div>
          <p className="type-eyebrow text-ink-3">
            {program.organisation
              ? t("from", { organisation: program.organisation })
              : title}
          </p>
          <h2 className="type-title mt-2 text-[28px]">{t("today")}</h2>
        </div>
        {program.today && !doneToday ? (
          <Today today={program.today} base={base} />
        ) : program.today ? (
          <>
            <p className="text-[20px] text-ink-2">{t("doneToday")}</p>
            {sessionOffer(program).kind === "session" && oneMore}
          </>
        ) : program.stage === "upcoming" ? (
          <p className="text-[20px] text-ink-2">
            {t("upcoming", {
              date: formatDate(program.starts_on, formatLocale),
            })}
          </p>
        ) : (
          <>
            <p className="text-[20px] text-ink-2">{t("weekDone")}</p>
            {program.week_complete && oneMore}
            {base === "/exercises" && (
              <Link
                href="/exercises"
                className={buttonClass(
                  program.week_complete ? "ghost" : "secondary",
                  "lg",
                  "h-14 w-full text-[18px]"
                )}
              >
                {t("playMore")}
              </Link>
            )}
          </>
        )}
      </Card>

      <div className="grid gap-6 sm:grid-cols-2">
        <Rhythm program={program} />
        <Path program={program} />
      </div>
    </div>
  );
}

function Today({
  today,
  base,
}: {
  today: NonNullable<MyProgram["today"]>;
  base: Base;
}) {
  const t = useTranslations("training.program");
  const locale = useLocale();
  // a session plays the exercises that are published, and its time is theirs, as its
  // own first screen says it; with none published there is none to start
  const offer = sessionOffer({ today, week_complete: false });
  const minutes = offer.kind === "session" ? offer.minutes : today.minutes;
  const name = (s: ProgramSlot) => localized(s.title, locale) || s.exercise;
  return (
    <>
      <p className="text-[20px] text-ink-2">{t("about", { minutes })}</p>
      <ol className="flex flex-col gap-3">
        {today.slots.map((s, i) => (
          <li
            key={`${s.exercise}-${i}`}
            className="flex flex-wrap items-center gap-4 rounded-2xl bg-surface-2 px-5 py-4"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[20px] font-semibold">{name(s)}</span>
              <span className="block text-[16px] text-ink-3">
                {[
                  t(`role.${roleKey(s.role)}`),
                  t("minutes", { minutes: s.minutes }),
                  s.available &&
                    (s.level_source === "target"
                      ? t("levelTarget")
                      : t("levelOwn")),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            {!s.available && (
              <span className="text-[16px] text-ink-3">{t("notYet")}</span>
            )}
          </li>
        ))}
      </ol>
      {offer.kind === "session" && (
        <Link href={todayHref(base)} className={BIG_BUTTON}>
          {t("start")}
        </Link>
      )}
    </>
  );
}

const ROLES = new Set(["warm_up", "core", "recall"]);
function roleKey(role: string): "warm_up" | "core" | "recall" {
  return (ROLES.has(role) ? role : "core") as "warm_up" | "core" | "recall";
}

function Rhythm({ program }: { program: MyProgram }) {
  const t = useTranslations("training.program");
  const circles = rhythmCircles(program.rhythm);
  return (
    <Card className="p-7">
      <h3 className="type-eyebrow text-ink-3">{t("week")}</h3>
      {circles.length === 0 ? (
        <p className="mt-4 text-[18px] text-ink-2">{t("restWeek")}</p>
      ) : (
        <p
          className="mt-4 flex gap-3"
          role="img"
          aria-label={t("rhythm", {
            done: program.rhythm.done,
            due: program.rhythm.due,
          })}
        >
          {circles.map((done, i) => (
            <span
              key={i}
              data-done={done}
              className={cn(
                "h-8 w-8 rounded-full border-2 border-accent",
                done && "bg-accent"
              )}
            />
          ))}
        </p>
      )}
    </Card>
  );
}

function Path({ program }: { program: MyProgram }) {
  const t = useTranslations("training.program");
  const weeks = program.path.slice(-PATH_SHOWN);
  return (
    <Card className="p-7">
      <h3 className="type-eyebrow text-ink-3">{t("path")}</h3>
      <p className="mt-4 text-[20px]">
        {t("weeksTrained", { count: program.weeks_trained })}
      </p>
      {weeks.length > 0 && (
        <p className="mt-4 flex flex-wrap items-center gap-2" aria-hidden>
          {weeks.map((w) => (
            <span
              key={w.week}
              className={cn(
                "h-3 w-6 rounded-full",
                w.done > 0 ? "bg-accent" : "bg-hairline-strong"
              )}
            />
          ))}
        </p>
      )}
    </Card>
  );
}
