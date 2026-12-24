"use client";

/**
 * The person's days of play: when, and what they played. No measure and no level: how it
 * is going is said in words, on its own page. Where the backend opens the statistics to
 * the person, each session of a day is a row that opens it (`[id]`), by its hour; a day
 * of games played on their own has nothing to open.
 *
 * One entry per calendar day, from the two places a day of play is kept: the sessions
 * (finished, or left early once a game was played) and the rounds kept for the person
 * (`GET /me/exercise-rounds`), where a game played on its own is found. A clinic's
 * patient reads the sessions their clinic holds (`GET /me/sessions`), with the way to a
 * result where it is shared in full; everybody else their own (`GET /sessions?mine=true`),
 * which is empty below Pro, where the rounds are not asked for either: history is Pro's.
 * Either list names the games finished in each session (`block_scores`), so a program's
 * session and one stopped after a game are listed by their games, as in the phone app
 * (`SessionsScreen`). Rounds that cannot be read take nothing away: the sessions alone
 * are shown.
 */
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { ListRow, Notice, Rows } from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { useFormatLocale } from "@/i18n/formatLocale";
import { api } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { atLeast, useOwnTier } from "@/lib/entitlements";
import { localized, useExercises } from "@/lib/exercises/catalogue";
import { type ExerciseRound, useExerciseRounds } from "@/lib/exercises/rounds";
import { formatDate } from "@/lib/format";
import { useMe } from "@/lib/me";
import { useOfficialTexts } from "@/lib/protocol/official";
import {
  type PlayedDay,
  finished,
  sessionDays,
  useMySessions,
} from "@/lib/sessionHistory";
import { useTrainingScreens } from "@/lib/programs";
import { useStatisticsDoor } from "@/lib/statistics";
import type { MySession } from "@/lib/subjects";
import { useCurrentWorkspace } from "@/lib/workspace";

interface Row {
  id: string;
  at: string;
  what: string;
  recording: string | null;
  /** The session the row opens, where the statistics are the person's to read. */
  session?: string;
}

export default function SessionsPage() {
  const t = useTranslations("app.me.sessions");
  const tStatistics = useTranslations("statistics");
  const errorMessage = useErrorMessage();
  const locale = useLocale();
  const dates = useFormatLocale();
  const official = useOfficialTexts();
  const me = useMe().data;
  const patient = me?.is_client === true;
  const workspace = useCurrentWorkspace();
  const clinic = useQuery({
    queryKey: ["me", "sessions"],
    queryFn: () => api.get<MySession[]>("me/sessions?limit=50"),
    enabled: patient,
  });
  const own = useMySessions(workspace, me !== undefined && !patient);
  const cards = useExercises().data ?? [];
  const nameOf = (slug: string) =>
    localized(cards.find((c) => c.slug === slug)?.title, locale) || slug;
  const list = new Intl.ListFormat(locale, { type: "unit" });

  // the rounds are history too: asked for by whoever has one, once that is known
  const tier = useOwnTier();
  const known = me !== undefined && (patient || tier !== null);
  const history = patient || (tier !== null && atLeast(tier, "pro"));
  const kept = useExerciseRounds(known && history);
  const rounds = !known
    ? undefined
    : !history || kept.isError
      ? NO_ROUNDS
      : kept.data;

  // the patient's sessions worth a day: finished, or stopped after a game was played
  const done = clinic.data && finished(clinic.data);
  const days: PlayedDay[] | undefined = patient
    ? clinic.data && rounds && sessionDays(clinic.data, rounds)
    : own.data && rounds && sessionDays(own.data, rounds);

  const opens = useStatisticsDoor(useTrainingScreens() === true) === "open";
  const hour = new Intl.DateTimeFormat(dates, {
    hour: "numeric",
    minute: "2-digit",
  });
  const startOf = new Map(
    [...(clinic.data ?? []), ...(own.data ?? [])].map((s) => [
      s.id,
      s.started_at,
    ])
  );

  const rows: Row[] | undefined = days?.flatMap((day) => {
    const sessions = day.sessions.flatMap(
      (id) => done?.find((s) => s.id === id) ?? []
    );
    const what =
      list.format(day.slugs.map(nameOf)) ||
      (sessions[0]
        ? official.card({
            title: sessions[0].title,
            slug: sessions[0].slug ?? "",
            visibility: sessions[0].visibility ?? "",
          }).title
        : "");
    // a result shared in full keeps its own way in, one row each as before
    const shared = sessions.flatMap((s) => s.recording_id ?? []);
    return shared.length > 0
      ? shared.map((recording): Row => ({
          id: recording,
          at: day.at,
          what,
          recording,
        }))
      : [
          { id: day.day, at: day.at, what, recording: null },
          ...(opens
            ? day.sessions.map((session): Row => ({
                id: session,
                at: startOf.get(session) ?? day.at,
                what,
                recording: null,
                session,
              }))
            : []),
        ];
  });
  const error = clinic.error ?? own.error;
  return (
    <SubPage title={t("title")}>
      {error && <Notice kind="problem">{errorMessage(error)}</Notice>}
      {rows?.length === 0 && <Notice title={t("none")}>{t("noneText")}</Notice>}
      {rows && rows.length > 0 && (
        <Rows label={t("title")}>
          {rows.map((row) => (
            <ListRow
              key={row.id}
              title={
                row.session
                  ? tStatistics("open", {
                      time: hour.format(new Date(row.at)),
                    })
                  : formatDate(row.at, dates)
              }
              value={
                row.recording ? t("open") : row.session ? undefined : row.what
              }
              href={
                row.recording
                  ? `/today/results/${row.recording}`
                  : row.session && `/account/sessions/${row.session}`
              }
            />
          ))}
        </Rows>
      )}
    </SubPage>
  );
}

const NO_ROUNDS: ExerciseRound[] = [];
