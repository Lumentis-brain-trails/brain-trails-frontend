"use client";

/**
 * The person's past sessions: when, and what they played. No measure and no level: how
 * it is going is said in words, on its own page. A clinic's patient reads the list their
 * clinic holds, with the way to a result where it is shared in full; everybody else
 * their own (`GET /sessions?mine=true`), which is empty below Pro.
 */
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { ListRow, Notice, Rows } from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { useFormatLocale } from "@/i18n/formatLocale";
import { api } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { localized, useExercises } from "@/lib/exercises/catalogue";
import { formatDate } from "@/lib/format";
import { useMe } from "@/lib/me";
import { useOfficialTexts } from "@/lib/protocol/official";
import { finished, playedSlugs, useMySessions } from "@/lib/sessionHistory";
import type { MySession } from "@/lib/subjects";
import { useCurrentWorkspace } from "@/lib/workspace";

interface Row {
  id: string;
  at: string;
  what: string;
  recording: string | null;
}

export default function SessionsPage() {
  const t = useTranslations("app.me.sessions");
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

  const rows: Row[] | undefined = patient
    ? clinic.data
        ?.filter((s) => s.status === "done")
        .map((s) => ({
          id: s.id,
          at: s.started_at,
          what: official.card({
            title: s.title,
            slug: s.slug ?? "",
            visibility: s.visibility ?? "",
          }).title,
          recording: s.recording_id ?? null,
        }))
    : own.data &&
      finished(own.data).map((s) => ({
        id: s.id,
        at: s.started_at,
        what: list.format(playedSlugs(s).map(nameOf)),
        recording: null,
      }));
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
              title={formatDate(row.at, dates)}
              value={row.recording ? t("open") : row.what}
              href={
                row.recording ? `/today/results/${row.recording}` : undefined
              }
            />
          ))}
        </Rows>
      )}
    </SubPage>
  );
}
