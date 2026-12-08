"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, Card, ErrorBanner, Skeleton } from "@/components/ui";
import { useOps, useOpsEnv } from "@console/components/env";
import { useErrorText } from "@console/components/useErrorText";
import type {
  ArchiveGlossary,
  ArchivePersonFacts,
  ArchivePersonSheet,
  ArchiveRecordingFacts,
  ArchiveRecordingSheet,
} from "@console/lib/client";
import { clock } from "../lib/archive";
import {
  type FactsOf,
  GROUPS,
  type Group,
  factsFilename,
  factsPath,
  formatChange,
  formatValue,
  measureGroups,
  saveFile,
  sparkline,
  trendsByBlock,
} from "../lib/facts";

type Facts = ArchiveRecordingFacts | ArchivePersonFacts;

/** A group's heading; a group this build does not know shows its own name. */
function useGroupName() {
  const t = useTranslations("console.eegArchive.facts.group");
  return (group: string) =>
    (GROUPS as readonly string[]).includes(group) ? t(group as Group) : group;
}

/** What the measures on the sheet mean, folded away until asked. */
function Glossary({ entries }: { entries: ArchiveGlossary[] }) {
  const t = useTranslations("console.eegArchive.facts");
  if (!entries.length) return null;
  return (
    <details className="text-[14px]">
      <summary className="cursor-pointer font-medium">{t("glossary")}</summary>
      <dl className="mt-2 grid gap-2">
        {entries.map((g) => (
          <div key={g.key}>
            <dt className="font-medium">
              {g.label}{" "}
              <span className="font-mono text-[12px] text-ink-3">
                {g.key} · {g.unit}
              </span>
            </dt>
            <dd className="text-ink-2">{g.meaning}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function Notes({ notes }: { notes: string[] }) {
  const t = useTranslations("console.eegArchive.facts");
  return (
    <div className="grid gap-1 text-[13px] text-ink-3">
      <p className="font-medium text-ink-2">{t("notes")}</p>
      <ul className="list-disc pl-5">
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </div>
  );
}

/** A recording's sheet: each counted block, its measures by group, then the glossary. */
function RecordingSheet({ sheet }: { sheet: ArchiveRecordingSheet }) {
  const t = useTranslations("console.eegArchive.facts");
  const groupName = useGroupName();
  const flagMeaning = new Map(sheet.flags.map((f) => [f.flag, f.meaning]));
  return (
    <div className="grid gap-5">
      <p className="text-[14px] text-ink-2">
        {sheet.recording.session
          ? t("session", {
              session: sheet.recording.session,
              day: sheet.recording.day ?? 0,
            })
          : t("sessionUnknown")}
        {sheet.superseded_blocks > 0 &&
          ` ${t("superseded", { n: sheet.superseded_blocks })}`}
      </p>
      {sheet.blocks.length === 0 && (
        <p className="text-[14px] text-ink-2">{t("noBlocks")}</p>
      )}
      {sheet.blocks.map((b) => (
        <section key={b.index} className="grid gap-2">
          <h4 className="font-semibold">
            {t("block", {
              index: b.index,
              label: b.label ?? b.kind ?? "–",
            })}{" "}
            <span className="font-normal text-ink-3 tabular-nums">
              {`${clock(b.t_start_s)} – ${clock(b.t_end_s)}`}
              {b.kind && b.label ? ` · ${b.kind}` : ""}
            </span>
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead className="text-[12px] text-ink-3">
                <tr className="border-b border-hairline">
                  <th className="py-1.5 pr-4 font-medium">{t("measure")}</th>
                  <th className="py-1.5 pr-4 text-right font-medium">
                    {t("value")}
                  </th>
                  <th className="py-1.5 font-medium">{t("unit")}</th>
                </tr>
              </thead>
              {measureGroups(b, sheet.glossary).map(({ group, rows }) => (
                <tbody key={group}>
                  <tr>
                    <th
                      colSpan={3}
                      className="pt-3 pb-1 text-[12px] font-medium tracking-wide text-ink-3 uppercase"
                    >
                      {groupName(group)}
                    </th>
                  </tr>
                  {rows.map((m) => (
                    <tr key={m.key} className="border-t border-hairline">
                      <td
                        className="py-1.5 pr-4"
                        title={m.meaning ?? undefined}
                      >
                        {m.label}
                      </td>
                      <td className="py-1.5 pr-4 text-right tabular-nums">
                        {formatValue(m.value, m.unit)}
                      </td>
                      <td className="py-1.5 text-ink-3">{m.unit}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
          {b.flags.length > 0 && (
            <ul className="flex flex-wrap gap-2 text-[12px]">
              {b.flags.map((f) => (
                <li
                  key={f}
                  title={flagMeaning.get(f)}
                  className="rounded-full bg-warn-soft px-2 py-0.5 text-warn"
                >
                  {flagMeaning.get(f) ?? f}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <Glossary entries={sheet.glossary} />
      <Notes notes={sheet.notes} />
    </div>
  );
}

const SPARK_W = 72;
const SPARK_H = 18;

/** A person's sheet: one table of trends per block, a sparkline per measure. */
function PersonSheet({ sheet }: { sheet: ArchivePersonSheet }) {
  const t = useTranslations("console.eegArchive.facts");
  const labels = new Map(sheet.glossary.map((g) => [g.key, g]));
  return (
    <div className="grid gap-5">
      <p className="text-[14px] text-ink-2">
        {t("span", {
          n: sheet.person.n_recordings,
          days: sheet.person.span_days,
        })}
      </p>
      {sheet.trends.length === 0 && (
        <p className="text-[14px] text-ink-2">{t("noTrend")}</p>
      )}
      {trendsByBlock(sheet.trends).map(({ block, trends }) => (
        <section key={block} className="grid gap-2">
          <h4 className="font-semibold">{block}</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead className="text-[12px] text-ink-3">
                <tr className="border-b border-hairline">
                  <th className="py-1.5 pr-4 font-medium">{t("measure")}</th>
                  <th className="py-1.5 pr-4 font-medium">{t("sessions")}</th>
                  <th className="py-1.5 pr-4 text-right font-medium">
                    {t("first")}
                  </th>
                  <th className="py-1.5 pr-4 text-right font-medium">
                    {t("last")}
                  </th>
                  <th className="py-1.5 pr-4 text-right font-medium">
                    {t("change")}
                  </th>
                  <th className="py-1.5 pr-4 text-right font-medium">
                    {t("perWeek")}
                  </th>
                  <th className="py-1.5 font-medium">{t("unit")}</th>
                </tr>
              </thead>
              <tbody>
                {trends.map((tr) => {
                  const g = labels.get(tr.measure);
                  return (
                    <tr key={tr.measure} className="border-t border-hairline">
                      <td className="py-1.5 pr-4" title={g?.meaning}>
                        {g?.label ?? tr.measure}
                      </td>
                      <td className="py-1.5 pr-4">
                        <span className="flex items-center gap-2">
                          <svg
                            width={SPARK_W}
                            height={SPARK_H}
                            aria-hidden
                            className="text-accent"
                          >
                            <polyline
                              points={sparkline(tr, SPARK_W, SPARK_H)}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={1.5}
                            />
                          </svg>
                          <span className="tabular-nums">{tr.n}</span>
                        </span>
                      </td>
                      <td className="py-1.5 pr-4 text-right tabular-nums">
                        {formatValue(tr.first, tr.unit)}
                      </td>
                      <td className="py-1.5 pr-4 text-right tabular-nums">
                        {formatValue(tr.last, tr.unit)}
                      </td>
                      <td className="py-1.5 pr-4 text-right tabular-nums">
                        {formatChange(tr.change, tr.unit)}
                      </td>
                      <td className="py-1.5 pr-4 text-right tabular-nums">
                        {formatChange(tr.slope_per_week, tr.unit)}
                      </td>
                      <td className="py-1.5 text-ink-3">{tr.unit}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <Glossary entries={sheet.glossary} />
      <Notes notes={sheet.notes} />
    </div>
  );
}

/**
 * The fact sheet of a recording or a person (backend OPS-0008): read only when asked,
 * since bt-ops audits every sheet it hands out; then drawn readably, and copied or
 * downloaded as Markdown or JSON exactly as bt-ops wrote it.
 */
export function FactSheet({
  of,
  subjectKey,
}: {
  of: FactsOf;
  subjectKey: string;
}) {
  const t = useTranslations("console.eegArchive.facts");
  const errorText = useErrorText();
  const envOps = useOps();
  const { env, cacheKey } = useOpsEnv();
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const facts = useQuery({
    queryKey: ["archive-facts", cacheKey, of, subjectKey],
    queryFn: () => envOps.get<Facts>(factsPath(of, subjectKey)),
    enabled: shown,
    retry: false,
  });
  const data = facts.data;

  const copy = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.markdown);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  };

  return (
    <Card className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h3 className="type-heading">{t("title")}</h3>
          <p className="text-[14px] text-ink-2">{t(`intro.${of}`)}</p>
        </div>
        <Button
          variant={shown ? "ghost" : "secondary"}
          size="sm"
          onClick={() => setShown((s) => !s)}
          aria-expanded={shown}
        >
          {shown ? t("hide") : t("show")}
        </Button>
      </div>
      {shown && facts.isPending && <Skeleton className="h-40" />}
      {shown && facts.isError && (
        <ErrorBanner message={errorText(facts.error)} />
      )}
      {shown && data && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={copy}>
              {copied === "yes" ? t("copied") : t("copy")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                saveFile(
                  factsFilename(env, of, subjectKey, "md"),
                  "text/markdown;charset=utf-8",
                  data.markdown
                )
              }
            >
              {t("markdown")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                saveFile(
                  factsFilename(env, of, subjectKey, "json"),
                  "application/json",
                  `${JSON.stringify(data.sheet, null, 2)}\n`
                )
              }
            >
              {t("json")}
            </Button>
            {copied === "no" && (
              <span className="text-[13px] text-danger">{t("copyFailed")}</span>
            )}
          </div>
          {"recording" in data.sheet ? (
            <RecordingSheet sheet={data.sheet} />
          ) : (
            <PersonSheet sheet={data.sheet} />
          )}
        </>
      )}
    </Card>
  );
}
