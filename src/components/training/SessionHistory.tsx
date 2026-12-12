"use client";

/**
 * Pro's history on home (V5-0004 amendment of 2026-12-09): the person's own sessions
 * from `GET /sessions?mine=true`, not their recordings, which are Premium's. Each row
 * says when, the program's week when the session ran one, and every exercise played
 * with its measure and where its level went. Rows open nothing: a recording's page is
 * Premium's, and a session without a headband has none.
 *
 * Exercise names come from the catalogue the app already holds (`useExercises`); an
 * exercise no longer listed there falls back to its slug.
 */
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useFormatLocale } from "@/i18n/formatLocale";
import { Card, EmptyState, Skeleton, buttonClass } from "@/components/ui";
import { localized, useExercises } from "@/lib/exercises/catalogue";
import { formatDate } from "@/lib/format";
import {
  type ExerciseScore,
  type SessionOut,
  exerciseScores,
  finished,
  levelMove,
  programPlace,
  useMySessions,
} from "@/lib/sessionHistory";

/** The measures with a name of their own; any other reads as a plain score. */
const NAMED_MEASURES = new Set(["d_prime"]);

export function SessionHistory({
  workspace,
}: {
  workspace: { id: string } | undefined;
}) {
  const t = useTranslations("home.sessions");
  const sessions = useMySessions(workspace);
  const list = finished(sessions.data ?? []);
  return (
    <section>
      <h2 className="type-heading mb-5 text-[22px]">{t("title")}</h2>
      {sessions.isPending && (
        <div className="grid gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      )}
      {sessions.isError && (
        <Card>
          <p className="text-ink-2">{t("loadFailed")}</p>
        </Card>
      )}
      {sessions.isSuccess && list.length === 0 && (
        <Card inset>
          <EmptyState
            title={t("emptyTitle")}
            text={t("emptyText")}
            action={
              <Link href="/exercises" className={buttonClass()}>
                {t("emptyAction")}
              </Link>
            }
          />
        </Card>
      )}
      {list.length > 0 && (
        <ul className="stagger grid gap-3">
          {list.map((s) => (
            <SessionRow key={s.id} session={s} />
          ))}
        </ul>
      )}
    </section>
  );
}

function SessionRow({ session }: { session: SessionOut }) {
  const t = useTranslations("home.sessions");
  const formatLocale = useFormatLocale();
  const place = programPlace(session);
  const scores = exerciseScores(session);
  const when = [
    formatDate(session.started_at, formatLocale),
    place ? t("week", { week: place.week }) : null,
    place?.extra ? t("extra") : null,
  ].filter((part): part is string => part !== null);
  return (
    <li>
      <Card className="p-5">
        <p className="type-caption text-ink-3">{when.join(" · ")}</p>
        {scores.length === 0 ? (
          <p className="mt-1 font-semibold">{session.title}</p>
        ) : (
          <ul className="mt-2 grid gap-1.5">
            {scores.map((score, i) => (
              <ScoreLine key={`${score.slug}-${i}`} score={score} />
            ))}
          </ul>
        )}
      </Card>
    </li>
  );
}

function ScoreLine({ score }: { score: ExerciseScore }) {
  const t = useTranslations("home.sessions");
  const locale = useLocale();
  const formatLocale = useFormatLocale();
  const exercises = useExercises();
  const card = exercises.data?.find((e) => e.slug === score.slug);
  const name = (card && localized(card.title, locale)) || score.slug;
  const value =
    score.measure && score.measure.value !== null
      ? score.measure.value.toLocaleString(formatLocale, {
          maximumFractionDigits: 1,
        })
      : null;
  const move = levelMove(score);
  const parts = [
    value !== null && score.measure
      ? NAMED_MEASURES.has(score.measure.name)
        ? t(`measure.${score.measure.name as "d_prime"}`, { value })
        : t("measure.other", { value })
      : null,
    move ? t(`level.${move}`) : null,
  ].filter((part): part is string => part !== null);
  return (
    <li className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <span className="font-semibold">{name}</span>
      {parts.length > 0 && (
        <span className="text-[15px] text-ink-2">{parts.join(" · ")}</span>
      )}
    </li>
  );
}
