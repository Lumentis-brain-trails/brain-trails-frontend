"use client";

import { useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import {
  Card,
  EmptyState,
  ErrorBanner,
  Select,
  Skeleton,
  cn,
} from "@/components/ui";
import { useOps, useOpsEnv } from "@console/components/env";
import { useErrorText } from "@console/components/useErrorText";
import type { LabProject, LabRunItem, LabRunStatus } from "@console/lib/client";
import { POLL_MS, isActive } from "../lib/lab";

/** The picker's "every project" value: not a name a project can have in a URL. */
const ALL = "\u0001all";

const TONE: Record<LabRunStatus, string> = {
  queued: "bg-surface-2 text-ink-2",
  running: "bg-warn-soft text-warn",
  done: "bg-ok-soft text-ok",
  failed: "bg-danger-soft text-danger",
};

/** A run's status as a small badge. */
export function StatusBadge({ status }: { status: LabRunStatus }) {
  const t = useTranslations("console.pipelineLab.status");
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-medium",
        TONE[status]
      )}
    >
      {t(status)}
    </span>
  );
}

/**
 * The runs of the environment being read, newest first (bt-ops keeps the last 100),
 * all of them or one project's. While one is unfinished the list is read again every
 * 3 s; then it stops. A probe and a pinned run say which run they came from.
 */
export function RunList({ onOpen }: { onOpen: (id: string) => void }) {
  const t = useTranslations("console.pipelineLab.list");
  const tEnv = useTranslations("console.env");
  const format = useFormatter();
  const errorText = useErrorText();
  const envOps = useOps();
  const { env, cacheKey } = useOpsEnv();
  const [project, setProject] = useState<string | null>(null);
  const projects = useQuery({
    queryKey: ["lab-projects", cacheKey],
    queryFn: () => envOps.get<LabProject[]>("lab/projects"),
  });
  const runs = useQuery({
    queryKey: ["lab-runs", cacheKey, project],
    queryFn: () =>
      envOps.get<LabRunItem[]>(
        project === null
          ? "lab/runs"
          : `lab/runs?project=${encodeURIComponent(project)}`
      ),
    refetchInterval: (query) =>
      query.state.data?.some((r) => isActive(r.status)) ? POLL_MS : false,
  });

  const picker = (projects.data ?? []).length > 0 && (
    <div className="sm:max-w-xs">
      <Select
        aria-label={t("project")}
        value={project ?? ALL}
        onChange={(e) =>
          setProject(e.target.value === ALL ? null : e.target.value)
        }
      >
        <option value={ALL}>{t("allProjects")}</option>
        <option value="">{t("noProject")}</option>
        {(projects.data ?? []).map((p) => (
          <option key={p.name} value={p.name}>
            {t("projectOption", { name: p.name, runs: p.runs })}
          </option>
        ))}
      </Select>
    </div>
  );
  if (runs.isPending) return <Skeleton className="h-40" />;
  if (runs.isError) return <ErrorBanner message={errorText(runs.error)} />;
  if (runs.data.length === 0) {
    return (
      <div className="grid gap-3">
        {picker}
        <Card>
          <EmptyState
            title={t("emptyTitle", { env: env ? tEnv(`name.${env}`) : "" })}
            text={t("emptyText")}
          />
        </Card>
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      {picker}
      <Card inset>
        <ul>
          {runs.data.map((run) => (
            <li
              key={run.id}
              className="border-t border-hairline first:border-t-0"
            >
              <button
                type="button"
                onClick={() => onOpen(run.id)}
                className="flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-surface-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {run.title}
                  </span>
                  <span className="block text-[13px] text-ink-3">
                    {t("line", {
                      when: format.relativeTime(new Date(run.created_at)),
                      who: run.created_by ?? t("someone"),
                    })}
                    {run.rerun_of && ` · ${t("rerun")}`}
                    {run.kind === "probe" && ` · ${t("probe")}`}
                    {run.kind !== "probe" &&
                      run.parent_id &&
                      ` · ${t("pinned")}`}
                    {run.project && ` · ${run.project}`}
                    {` · ${run.config_hash.slice(0, 8)}`}
                  </span>
                </span>
                <StatusBadge status={run.status} />
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
