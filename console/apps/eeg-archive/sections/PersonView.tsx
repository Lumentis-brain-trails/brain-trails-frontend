"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button, Card, ErrorBanner, KeyValue, Skeleton } from "@/components/ui";
import { useOps, useOpsEnv } from "@console/components/env";
import { useErrorText } from "@console/components/useErrorText";
import type { ArchivePerson } from "@console/lib/client";
import type { Open } from "../EegArchiveApp";
import { clock } from "../lib/archive";
import { FactSheet } from "./FactSheet";
import { DerivativeMarks, ProtocolName, QualityBadge } from "./RecordingList";

/**
 * One person under their key: who they are in categories, and their recordings oldest
 * first, each on its day counted from their first (the spacing of sessions, no date),
 * and their fact sheet with each measure's trend across sessions.
 */
export function PersonView({
  personKey,
  open,
}: {
  personKey: string;
  open: Open;
}) {
  const t = useTranslations("console.eegArchive.person");
  const errorText = useErrorText();
  const envOps = useOps();
  const { cacheKey } = useOpsEnv();
  const person = useQuery({
    queryKey: ["archive-person", cacheKey, personKey],
    queryFn: () => envOps.get<ArchivePerson>(`archive/people/${personKey}`),
    retry: false,
  });
  const back = (
    <div>
      <Button variant="ghost" size="sm" onClick={() => open(null)}>
        {t("back")}
      </Button>
    </div>
  );
  if (person.isPending) return <Skeleton className="h-64" />;
  if (person.isError)
    return (
      <div className="grid gap-4">
        {back}
        <ErrorBanner message={errorText(person.error)} />
      </div>
    );
  const p = person.data;
  return (
    <div className="grid gap-6">
      {back}
      <Card className="grid gap-4">
        <h3 className="type-heading">{t("title", { key: p.person_key })}</h3>
        <div className="grid gap-x-8 sm:grid-cols-2">
          <KeyValue label={t("ageBand")} value={p.age_band ?? "–"} />
          <KeyValue label={t("sex")} value={p.sex ?? "–"} />
          <KeyValue label={t("devices")} value={p.devices.join(", ") || "–"} />
          <KeyValue
            label={t("months")}
            value={
              p.first_month === p.last_month
                ? p.first_month
                : `${p.first_month} – ${p.last_month}`
            }
          />
          <KeyValue label={t("recordings")} value={p.recordings.length} />
        </div>
      </Card>
      <FactSheet of="person" subjectKey={p.person_key} />
      <Card inset>
        <ol>
          {p.recordings.map((r) => (
            <li
              key={r.key}
              className="border-t border-hairline first:border-t-0"
            >
              <button
                type="button"
                onClick={() => open({ recording: r.key })}
                className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-left hover:bg-surface-2"
              >
                <span className="w-20 shrink-0 font-medium tabular-nums">
                  {t("day", { day: r.day })}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">
                    <ProtocolName row={r} />
                  </span>
                  <span className="block text-[13px] text-ink-3">
                    {r.blocks.join(", ") || "–"} · {clock(r.duration_s)} ·{" "}
                    <span className="font-mono">{r.key}</span>
                  </span>
                </span>
                <QualityBadge verdict={r.quality} />
                <DerivativeMarks row={r} />
              </button>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
