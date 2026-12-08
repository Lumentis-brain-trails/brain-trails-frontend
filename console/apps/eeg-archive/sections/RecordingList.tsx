"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  Select,
  Skeleton,
  cn,
} from "@/components/ui";
import { useOps, useOpsEnv } from "@console/components/env";
import { useErrorText } from "@console/components/useErrorText";
import type {
  ArchiveCsvDictionary,
  ArchiveOptions,
  ArchiveRecording,
} from "@console/lib/client";
import type { Open } from "../EegArchiveApp";
import {
  type ArchiveFilters,
  DERIVATIVES,
  clock,
  listPath,
  noFilters,
} from "../lib/archive";
import { csvPath, dictionaryMarkdown, saveFile } from "../lib/facts";

const QUALITY_TONE: Record<string, string> = {
  good: "bg-ok-soft text-ok",
  usable: "bg-warn-soft text-warn",
  poor: "bg-danger-soft text-danger",
};

/** A quality verdict as a small badge; a dash before the recording was analysed. */
export function QualityBadge({ verdict }: { verdict: string | null }) {
  const t = useTranslations("console.eegArchive.quality");
  if (!verdict) return <span className="text-ink-3">–</span>;
  const known =
    verdict === "good" || verdict === "usable" || verdict === "poor";
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[12px] font-medium",
        QUALITY_TONE[verdict] ?? "bg-surface-2 text-ink-2"
      )}
    >
      {known ? t(verdict) : verdict}
    </span>
  );
}

/** Which derivatives a recording has: four small marks, filled when present. */
export function DerivativeMarks({ row }: { row: ArchiveRecording }) {
  const t = useTranslations("console.eegArchive.derivative");
  return (
    <span className="flex gap-1">
      {DERIVATIVES.map((d) => (
        <span
          key={d}
          title={t(d)}
          aria-label={`${t(d)}: ${row.derivatives[d] ? t("yes") : t("no")}`}
          className={cn(
            "rounded px-1.5 py-0.5 font-mono text-[11px]",
            row.derivatives[d]
              ? "bg-accent-soft text-accent"
              : "bg-surface-2 text-ink-3 line-through"
          )}
        >
          {t(`short.${d}`)}
        </span>
      ))}
    </span>
  );
}

/** A protocol's name as the archive may show it. */
export function ProtocolName({ row }: { row: ArchiveRecording }) {
  const t = useTranslations("console.eegArchive.list");
  if (row.protocol) return <>{row.protocol}</>;
  return (
    <span className="text-ink-3">
      {row.has_protocol ? t("privateProtocol") : t("noProtocol")}
    </span>
  );
}

function Filters({
  options,
  value,
  onChange,
}: {
  options: ArchiveOptions | undefined;
  value: ArchiveFilters;
  onChange: (f: ArchiveFilters) => void;
}) {
  const t = useTranslations("console.eegArchive.filters");
  const set = <K extends keyof ArchiveFilters>(k: K, v: ArchiveFilters[K]) =>
    onChange({ ...value, [k]: v });
  const label = (o: {
    value: string;
    label?: string | null;
    recordings: number;
  }) => t("option", { label: o.label ?? o.value, recordings: o.recordings });
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field label={t("protocol")}>
        <Select
          value={value.protocol}
          onChange={(e) => set("protocol", e.target.value)}
        >
          <option value="">{t("any")}</option>
          {options?.protocols.map((o) => (
            <option key={o.value} value={o.value}>
              {label(o)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("device")}>
        <Select
          value={value.device}
          onChange={(e) => set("device", e.target.value)}
        >
          <option value="">{t("any")}</option>
          {options?.devices.map((o) => (
            <option key={o.value} value={o.value}>
              {label(o)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("quality")}>
        <Select
          value={value.quality}
          onChange={(e) =>
            set("quality", e.target.value as ArchiveFilters["quality"])
          }
        >
          <option value="">{t("any")}</option>
          {options?.qualities.map((o) => (
            <option key={o.value} value={o.value}>
              {label(o)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("reve")}>
        <Select
          value={value.reve}
          onChange={(e) =>
            set("reve", e.target.value as ArchiveFilters["reve"])
          }
        >
          <option value="">{t("any")}</option>
          <option value="yes">{t("withReve")}</option>
          <option value="no">{t("withoutReve")}</option>
        </Select>
      </Field>
    </div>
  );
}

/**
 * The list's selection as a CSV of recordings x blocks (backend OPS-0008), and the
 * CSV's data dictionary as Markdown. Both are read with the environment's header, so
 * they go through the client rather than a plain link.
 */
function Downloads({ filters }: { filters: ArchiveFilters }) {
  const t = useTranslations("console.eegArchive.csv");
  const errorText = useErrorText();
  const envOps = useOps();
  const { env } = useOpsEnv();
  const [busy, setBusy] = useState<"csv" | "dictionary" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (what: "csv" | "dictionary") => {
    setBusy(what);
    setError(null);
    try {
      if (what === "csv") {
        const file = await envOps.file(csvPath(filters));
        saveFile(
          file.filename ?? `eeg-archive-${env ?? "home"}-blocks.csv`,
          "text/csv;charset=utf-8",
          file.text
        );
      } else {
        const dictionary =
          await envOps.get<ArchiveCsvDictionary>("archive/dictionary");
        saveFile(
          "eeg-archive-blocks-dictionary.md",
          "text/markdown;charset=utf-8",
          dictionaryMarkdown(dictionary)
        );
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => run("csv")}
          disabled={busy !== null}
        >
          {busy === "csv" ? t("preparing") : t("download")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => run("dictionary")}
          disabled={busy !== null}
        >
          {t("dictionary")}
        </Button>
        <span className="text-[13px] text-ink-3">{t("hint")}</span>
      </div>
      {error && <ErrorBanner message={error} />}
    </div>
  );
}

/**
 * The research-consented recordings of the environment being read, newest first, 50
 * at a time ("more" follows bt-ops's cursor). A row opens the recording; its person
 * key opens the person.
 */
export function RecordingList({ open }: { open: Open }) {
  const t = useTranslations("console.eegArchive.list");
  const tEnv = useTranslations("console.env");
  const errorText = useErrorText();
  const envOps = useOps();
  const { env, cacheKey } = useOpsEnv();
  const [filters, setFilters] = useState<ArchiveFilters>(noFilters);
  const options = useQuery({
    queryKey: ["archive-options", cacheKey],
    queryFn: () => envOps.get<ArchiveOptions>("archive/options"),
  });
  const rows = useInfiniteQuery({
    queryKey: ["archive-recordings", cacheKey, filters],
    queryFn: ({ pageParam }) =>
      envOps.page<ArchiveRecording>(listPath(filters, pageParam)),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next,
  });
  const items = rows.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="grid gap-6">
      {options.data && (
        <p className="text-[14px] text-ink-2">
          {t("overview", {
            env: env ? tEnv(`name.${env}`) : "",
            recordings: options.data.recordings,
            people: options.data.people,
          })}
          {!options.data.signals && ` ${t("noSignals")}`}
        </p>
      )}
      {options.isError && <ErrorBanner message={errorText(options.error)} />}
      <Filters options={options.data} value={filters} onChange={setFilters} />
      <Downloads filters={filters} />
      {rows.isPending ? (
        <Skeleton className="h-64" />
      ) : rows.isError ? (
        <ErrorBanner message={errorText(rows.error)} />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState title={t("emptyTitle")} text={t("emptyText")} />
        </Card>
      ) : (
        <Card inset>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead className="text-[12px] text-ink-3">
                <tr className="border-b border-hairline">
                  {(
                    [
                      "key",
                      "person",
                      "month",
                      "protocol",
                      "blocks",
                      "quality",
                      "derivatives",
                    ] as const
                  ).map((c) => (
                    <th key={c} className="px-4 py-2.5 font-medium">
                      {t(`column.${c}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <tr
                    key={row.key}
                    className="border-b border-hairline last:border-b-0 hover:bg-surface-2"
                  >
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => open({ recording: row.key })}
                        className="font-mono text-[13px] text-accent hover:underline"
                      >
                        {row.key}
                      </button>
                      <span className="block text-[12px] text-ink-3">
                        {row.device} · {clock(row.duration_s)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => open({ person: row.person_key })}
                        className="font-mono text-[13px] hover:underline"
                      >
                        {row.person_key}
                      </button>
                      <span className="block text-[12px] text-ink-3">
                        {[row.age_band, row.sex].filter(Boolean).join(" · ") ||
                          "–"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 tabular-nums">{row.month}</td>
                    <td className="px-4 py-2.5">
                      <ProtocolName row={row} />
                    </td>
                    <td className="max-w-[16rem] px-4 py-2.5 text-ink-2">
                      {row.blocks.length ? row.blocks.join(", ") : "–"}
                    </td>
                    <td className="px-4 py-2.5">
                      <QualityBadge verdict={row.quality} />
                    </td>
                    <td className="px-4 py-2.5">
                      <DerivativeMarks row={row} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {rows.hasNextPage && (
        <div>
          <Button
            variant="secondary"
            onClick={() => rows.fetchNextPage()}
            disabled={rows.isFetchingNextPage}
          >
            {t("more")}
          </Button>
        </div>
      )}
    </div>
  );
}
