"use client";

/**
 * The path, for Pro and for a clinic's patient (plan V5 C3, backend V5-0006): today's
 * session, this week's rhythm as circles, the weeks trained, a carer's latest message.
 *
 * Starting today's session in one tap needs M1/M2 (a session without a headband, built
 * from the slots). Until then the card says what to play, in order, and each exercise
 * opens on its own page at the program's pinned version, starting where the carer
 * chose when they set a target. Levels are said in words, never as numbers (ux.md
 * rule 6); a week with fewer sessions than asked is simply not full, never "missed".
 */
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useFormatLocale } from "@/i18n/formatLocale";
import { Card, buttonClass, cn } from "@/components/ui";
import { exerciseHref, localized } from "@/lib/exercises/catalogue";
import { formatDate } from "@/lib/format";
import {
  type MyProgram,
  type ProgramSlot,
  rhythmCircles,
} from "@/lib/programs";
import { BIG_BUTTON } from "./calm";

/** The last weeks drawn on the path; older ones are counted, not drawn. */
const PATH_SHOWN = 12;

export function ProgramCard({
  program,
  base,
}: {
  program: MyProgram;
  base: "/exercises" | "/my/exercises";
}) {
  const t = useTranslations("training.program");
  const locale = useLocale();
  const formatLocale = useFormatLocale();
  const message = program.messages[0];
  const title = localized(program.program_title, locale);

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
        {program.today ? (
          <Today today={program.today} base={base} />
        ) : program.stage === "upcoming" ? (
          <p className="text-[20px] text-ink-2">
            {t("upcoming", {
              date: formatDate(program.starts_on, formatLocale),
            })}
          </p>
        ) : (
          <>
            <p className="text-[20px] text-ink-2">{t("weekDone")}</p>
            {base === "/exercises" && (
              <Link
                href="/exercises"
                className={buttonClass(
                  "secondary",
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
  base: "/exercises" | "/my/exercises";
}) {
  const t = useTranslations("training.program");
  const locale = useLocale();
  const first = today.slots.find((s) => s.available);
  const href = (s: ProgramSlot) =>
    exerciseHref(base, s.exercise, {
      version: s.version,
      level: s.level_source === "target" ? s.level : null,
    });
  const name = (s: ProgramSlot) => localized(s.title, locale) || s.exercise;
  return (
    <>
      <p className="text-[20px] text-ink-2">
        {t("about", { minutes: today.minutes })}
      </p>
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
            {s.available ? (
              <Link
                href={href(s)}
                className="pressable inline-flex h-14 items-center rounded-full px-6 text-[18px] font-medium text-accent hover:bg-accent-soft"
                aria-label={t("openNamed", { title: name(s) })}
              >
                {t("open")}
              </Link>
            ) : (
              <span className="text-[16px] text-ink-3">{t("notYet")}</span>
            )}
          </li>
        ))}
      </ol>
      {first && (
        <Link href={href(first)} className={BIG_BUTTON}>
          {t("start", { title: name(first) })}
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
