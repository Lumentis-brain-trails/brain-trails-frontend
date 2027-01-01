"use client";

/**
 * The person's days of play, a panel for each, as the phone app's `SessionsScreen`: when,
 * and what they played. No measure and no level: how it is going is said in words, on its
 * own page. Where the backend opens the statistics to the person, each session of a day
 * is a row that opens it (`[id]`), by its hour; a day of games played on their own has
 * nothing to open.
 *
 * One entry per calendar day, from the two places a day of play is kept: the sessions in
 * which a game was played, finished or left early, and the rounds kept for the person
 * (`GET /me/exercise-rounds`), where a game played on its own is found. A clinic's
 * patient reads the sessions their clinic holds (`GET /me/sessions`), with the way to a
 * result where it is shared in full; everybody else their own (`GET /sessions?mine=true`),
 * which is empty below Pro, where the rounds are not asked for either: history is Pro's.
 * Rounds that cannot be read take nothing away: the sessions alone are shown.
 */
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { ListRow, Notice, Panel, SectionTitle } from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { GameRow } from "@/components/moments/GameRow";
import { useFormatLocale } from "@/i18n/formatLocale";
import { api } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { atLeast, useOwnTier } from "@/lib/entitlements";
import { localized, useExercises } from "@/lib/exercises/catalogue";
import { type ExerciseRound, useExerciseRounds } from "@/lib/exercises/rounds";
import { useMe } from "@/lib/me";
import { useOfficialTexts } from "@/lib/protocol/official";
import {
  type PlayedDay,
  sessionDays,
  useMySessions,
} from "@/lib/sessionHistory";
import { useStatisticsDoor } from "@/lib/statistics";
import type { MySession } from "@/lib/subjects";
import { useCurrentWorkspace } from "@/lib/workspace";

const NO_ROUNDS: ExerciseRound[] = [];
/** A result the clinic shares in full is there to be opened, whatever was played. */
const shared = (session: MySession) => Boolean(session.recording_id);

export default function SessionsPage() {
  const t = useTranslations("app.me.sessions");
  const errorMessage = useErrorMessage();
  const me = useMe().data;
  const patient = me?.is_client === true;
  const workspace = useCurrentWorkspace();
  const clinic = useQuery({
    queryKey: ["me", "sessions"],
    queryFn: () => api.get<MySession[]>("me/sessions?limit=50"),
    enabled: patient,
  });
  const own = useMySessions(workspace, me !== undefined && !patient);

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
  // a day is written with its games' names: they come first, or they are not coming
  const naming = useExercises().isLoading;
  const days = naming
    ? undefined
    : patient
      ? clinic.data && rounds && sessionDays(clinic.data, rounds, shared)
      : own.data && rounds && sessionDays(own.data, rounds);
  const failed = days ? null : (clinic.error ?? own.error);
  return (
    <SubPage title={t("title")}>
      {failed && <Notice kind="problem">{errorMessage(failed)}</Notice>}
      {days?.length === 0 && <Notice title={t("none")}>{t("noneText")}</Notice>}
      {days?.map((day) => (
        <Day key={day.day} day={day} results={clinic.data ?? []} />
      ))}
    </SubPage>
  );
}

function Day({ day, results }: { day: PlayedDay; results: MySession[] }) {
  const t = useTranslations("app.me.sessions");
  const tStatistics = useTranslations("statistics");
  const locale = useLocale();
  const dates = useFormatLocale();
  const official = useOfficialTexts();
  const cards = useExercises().data ?? [];
  const opens = useStatisticsDoor() === "open";
  const nameOf = (slug: string) =>
    localized(cards.find((c) => c.slug === slug)?.title, locale) || slug;
  const date = new Date(day.at).toLocaleDateString(dates, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const hour = (iso: string) =>
    tStatistics("open", {
      time: new Date(iso).toLocaleTimeString(dates, {
        hour: "numeric",
        minute: "2-digit",
      }),
    });
  const ofDay = day.sessions.flatMap(({ id }) =>
    results.filter((s) => s.id === id && shared(s))
  );
  const names =
    day.slugs.map(nameOf).join(" · ") ||
    ofDay
      .map(
        (s) =>
          official.card({
            title: s.title,
            slug: s.slug ?? "",
            visibility: s.visibility ?? "",
          }).title
      )
      .join(" · ");
  return (
    <Panel as="section" tone="strong" className="flex flex-col gap-3">
      <SectionTitle>
        {date.charAt(0).toUpperCase() + date.slice(1)}
      </SectionTitle>
      {day.slugs.length > 0 && (
        <GameRow
          games={day.slugs.map((slug) => ({
            slug,
            title: nameOf(slug),
            state: "done" as const,
          }))}
        />
      )}
      <p className="g-small m-0">{names}</p>
      {(opens || ofDay.length > 0) && day.sessions.length > 0 && (
        // the rows have their own margins: they reach the panel's edge
        <div className="g-rows -mx-[18px] -mb-2.5">
          {opens &&
            day.sessions.map(({ id, at }) => (
              <ListRow
                key={id}
                title={hour(at)}
                href={`/account/sessions/${id}`}
              />
            ))}
          {ofDay.map((s) => (
            <ListRow
              key={s.recording_id}
              title={hour(s.started_at)}
              value={t("open")}
              href={`/today/results/${s.recording_id}`}
            />
          ))}
        </div>
      )}
    </Panel>
  );
}
