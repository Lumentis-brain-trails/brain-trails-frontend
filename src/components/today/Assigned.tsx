"use client";

/**
 * What the clinic gave the person to run besides the program: a card each, under
 * today's session and never instead of it (gap L3, step 4.3). Nothing when nothing is
 * assigned, or where assignments are off.
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useFormatLocale } from "@/i18n/formatLocale";
import { BigButton, Panel, SectionTitle } from "@/components/glass";
import { api } from "@/lib/api";
import { useFeature } from "@/lib/features";
import { formatDate } from "@/lib/format";
import { useMe } from "@/lib/me";
import { useOfficialTexts } from "@/lib/protocol/official";
import { type MyAssignment, isLate, runsLeft } from "@/lib/subjects";

export function Assigned() {
  const on = useFeature("assignments");
  const patient = useMe().data?.is_client === true;
  const list = useQuery({
    queryKey: ["me", "assignments"],
    queryFn: () => api.get<MyAssignment[]>("me/assignments"),
    enabled: on && patient,
  });
  return (list.data ?? []).map((a) => <AssignedCard key={a.id} given={a} />);
}

function AssignedCard({ given: a }: { given: MyAssignment }) {
  const t = useTranslations("app.assigned");
  const locale = useFormatLocale();
  const shown = useOfficialTexts().card({
    title: a.title,
    summary: a.summary,
    slug: a.slug,
    visibility: a.visibility,
  });
  const left = runsLeft(a);
  const minutes = Math.max(1, Math.round(a.est_duration_s / 60));
  const facts = [
    a.due_at && t("due", { date: formatDate(a.due_at, locale) }),
    left !== null && t("left", { left }),
  ].filter(Boolean);
  return (
    <Panel as="section" className="flex flex-col gap-3">
      <p className="g-small m-0 font-bold">
        {t("from", { name: a.organisation })}
      </p>
      <SectionTitle note={t("minutes", { minutes })}>
        {shown.title}
      </SectionTitle>
      {shown.summary && <p className="g-body m-0">{shown.summary}</p>}
      {a.note && <p className="g-body m-0">{a.note}</p>}
      {facts.length > 0 && <p className="g-small m-0">{facts.join(" · ")}</p>}
      {a.due_at && isLate(a.due_at) && (
        <p className="g-small m-0">{t("late")}</p>
      )}
      <p className="g-small m-0">{t("needs")}</p>
      <BigButton kind="quiet" icon="headband" href={`/today/run/${a.id}`}>
        {t("start")}
      </BigButton>
    </Panel>
  );
}
