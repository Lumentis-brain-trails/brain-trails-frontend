"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button, ErrorBanner, Select, Spinner, cn } from "@/components/ui";
import { useErrorText } from "@console/components/useErrorText";
import type { DatasetOut } from "./lib/types";
import { STUDIO_TABS, runIsActive, type StudioTab } from "./lib/studio";
import { CohortTab } from "./CohortTab";
import { CommunityTab } from "./CommunityTab";
import { CompassTab } from "./CompassTab";
import { DagCanvasTab } from "./DagCanvasTab";
import { useStudio } from "./StudioContext";
import { TablesTab } from "./TablesTab";
import { VisualizationsTab } from "./VisualizationsTab";

const TAB_BODY: Record<StudioTab, () => React.ReactNode> = {
  compass: () => <CompassTab />,
  cohort: () => <CohortTab />,
  canvas: () => <DagCanvasTab />,
  figures: () => <VisualizationsTab />,
  tables: () => <TablesTab />,
  community: () => <CommunityTab />,
};

/** A small status pill for a run: queued, running, done or failed. */
export function RunStatusPill({ status }: { status: string }) {
  const t = useTranslations("console.pipelineLab.studio.status");
  const known = ["queued", "running", "done", "failed"].includes(status);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium",
        status === "done" && "bg-emerald-500/15 text-emerald-300",
        status === "failed" && "bg-rose-500/15 text-rose-300",
        (status === "queued" || status === "running") &&
          "bg-surface-3 text-ink-2"
      )}
    >
      {(status === "queued" || status === "running") && (
        <Spinner className="h-3 w-3" />
      )}
      {known ? t(status as "queued" | "running" | "done" | "failed") : status}
    </span>
  );
}

/** Run history drawer: the environment's latest runs; picking one loads its results. */
function HistoryDrawer({ onClose }: { onClose: () => void }) {
  const t = useTranslations("console.pipelineLab.studio.history");
  const { runs, runId, setRunId, setExperiment, setTab } = useStudio();
  return (
    <aside
      aria-label={t("title")}
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-hairline bg-surface/95 shadow-2xl backdrop-blur"
    >
      <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
        <h2 className="text-sm font-semibold">{t("title")}</h2>
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t("close")}
        </Button>
      </div>
      <ul className="flex-1 overflow-y-auto">
        {runs.length === 0 && (
          <li className="px-4 py-6 text-sm text-ink-2">{t("empty")}</li>
        )}
        {runs.map((r) => (
          <li key={r.id} className="border-b border-hairline">
            <button
              type="button"
              onClick={() => {
                setRunId(r.id);
                const config = r.config as { version?: number } | null;
                if (config?.version === 2) {
                  setExperiment(config as Parameters<typeof setExperiment>[0]);
                }
                setTab("figures");
                onClose();
              }}
              className={cn(
                "w-full px-4 py-3 text-left hover:bg-surface-2",
                r.id === runId && "bg-surface-3"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium">{r.title}</span>
                <RunStatusPill status={r.status} />
              </div>
              <div className="mt-1 text-[12px] text-ink-2">
                {t("meta", {
                  when: new Date(r.created_at).toLocaleString(),
                  who: r.created_by ?? "—",
                })}
              </div>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

/** Saved experiments: open one to keep working, start a new one, or delete one. */
function ExperimentsDrawer({ onClose }: { onClose: () => void }) {
  const t = useTranslations("console.pipelineLab.studio.experiments");
  const { saved, savedId, openExperiment, removeSaved } = useStudio();
  return (
    <aside
      aria-label={t("title")}
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-hairline bg-surface shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2 border-b border-hairline px-4 py-3">
        <h2 className="text-sm font-semibold">{t("title")}</h2>
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={() => {
              openExperiment(null);
              onClose();
            }}
          >
            {t("new")}
          </Button>
          <Button variant="ghost" size="sm" onClick={onClose}>
            {t("close")}
          </Button>
        </div>
      </div>
      <p className="px-4 pt-3 text-[12px] text-ink-3">{t("where")}</p>
      <ul className="flex-1 overflow-y-auto">
        {saved.length === 0 && (
          <li className="px-4 py-6 text-sm text-ink-2">{t("empty")}</li>
        )}
        {saved.map((e) => (
          <li
            key={e.id}
            className={cn(
              "flex items-center gap-2 border-b border-hairline px-4 py-3",
              e.id === savedId && "bg-surface-2"
            )}
          >
            <button
              type="button"
              className="min-w-0 flex-1 text-left"
              onClick={() => {
                openExperiment(e);
                onClose();
              }}
            >
              <span className="block truncate text-sm font-medium">
                {e.title || t("untitled")}
              </span>
              <span className="block text-[12px] text-ink-3">
                {t("meta", {
                  when: new Date(e.updatedAt).toLocaleString(),
                  steps: e.experiment.steps.length,
                })}
              </span>
            </button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (window.confirm(t("deletePrompt"))) removeSaved(e.id);
              }}
            >
              {t("delete")}
            </Button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

/**
 * The Research Studio: an IDE-like header (environment, dataset, history, Run) over six
 * workspace tabs. Ctrl/Cmd+Enter runs the current experiment from anywhere in the studio.
 */
export function StudioShell() {
  const t = useTranslations("console.pipelineLab.studio");
  const errorText = useErrorText();
  const {
    env,
    client,
    experiment,
    setExperiment,
    tab,
    setTab,
    run,
    submit,
    submitting,
    submitError,
    dirty,
    savedId,
    save,
    saving,
    saveError,
  } = useStudio();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [experimentsOpen, setExperimentsOpen] = useState(false);

  const datasets = useQuery({
    queryKey: ["studio-datasets", env],
    queryFn: () => client.get<DatasetOut[]>("lab/datasets"),
    enabled: env !== null,
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        if (!submitting) submit();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        save();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [submit, submitting, save]);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-surface text-ink">
      <header className="bg-surface">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 md:px-6">
          <div className="mr-auto flex min-w-0 flex-col">
            <span className="font-display bg-[linear-gradient(90deg,var(--trail-a),var(--trail-b)_33%,var(--trail-c)_66%,var(--trail-d))] bg-clip-text text-2xl leading-tight font-bold tracking-tight text-transparent">
              {t("eyebrow")}
            </span>
            <div className="flex min-w-0 items-center gap-2">
              <input
                aria-label={t("experiments.nameLabel")}
                value={experiment.title ?? ""}
                placeholder={t("untitled")}
                onChange={(e) =>
                  setExperiment({ ...experiment, title: e.target.value })
                }
                className="min-w-0 flex-1 rounded-md bg-transparent px-1 py-0.5 text-[14px] text-ink-2 outline-none placeholder:text-ink-3 hover:bg-surface-2 focus:bg-surface-2 focus:text-ink"
              />
              <span
                className={cn(
                  "shrink-0 text-[12px]",
                  dirty ? "text-[var(--trail-a)]" : "text-ink-3"
                )}
              >
                {dirty
                  ? t("experiments.unsaved")
                  : savedId
                    ? t("experiments.saved")
                    : null}
              </span>
            </div>
          </div>
          <label className="flex items-center gap-2 text-[12px] text-ink-2">
            <span>{t("dataset")}</span>
            <Select
              className="h-8 w-48 text-[13px]"
              value={experiment.dataset_id ?? ""}
              onChange={(e) =>
                setExperiment({
                  ...experiment,
                  dataset_id: e.target.value || null,
                })
              }
            >
              <option value="">{t("datasetArchive")}</option>
              {(datasets.data ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </label>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setExperimentsOpen(true)}
          >
            {t("experiments.button")}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={save}
            disabled={saving || (!dirty && savedId !== null)}
            title={t("experiments.saveShortcut")}
          >
            {t("experiments.save")}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setHistoryOpen(true)}
          >
            {t("historyButton")}
          </Button>
          {run && <RunStatusPill status={run.status} />}
          <Button
            size="sm"
            onClick={submit}
            disabled={submitting || env === null || runIsActive(run)}
            title={t("runShortcut")}
          >
            {submitting ? <Spinner /> : null}
            {t("run")}
          </Button>
        </div>
        <nav
          role="tablist"
          aria-label={t("tabsLabel")}
          className="flex gap-1 overflow-x-auto px-4 md:px-6"
        >
          {STUDIO_TABS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                "border-b-2 px-3 py-2 text-[13px] font-medium whitespace-nowrap",
                tab === id
                  ? "border-ink text-ink"
                  : "border-transparent text-ink-2 hover:text-ink"
              )}
            >
              {t(`tabs.${id}`)}
            </button>
          ))}
        </nav>
      </header>
      <div
        aria-hidden
        className="h-0.5 bg-[linear-gradient(90deg,var(--trail-a),var(--trail-b)_33%,var(--trail-c)_66%,var(--trail-d))] opacity-70"
      />
      {submitError ? (
        <div className="px-4 pt-4 md:px-6">
          <ErrorBanner message={errorText(submitError)} />
        </div>
      ) : null}
      {saveError ? (
        <div className="px-4 pt-4 md:px-6">
          <ErrorBanner message={errorText(saveError)} />
        </div>
      ) : null}
      {run?.status === "failed" && run.error && (
        <div className="px-4 pt-4 md:px-6">
          <ErrorBanner message={t("runFailed", { error: run.error })} />
        </div>
      )}
      <main
        role="tabpanel"
        className="min-h-0 flex-1 overflow-auto px-4 py-6 md:px-6"
      >
        {TAB_BODY[tab]()}
      </main>
      {historyOpen && <HistoryDrawer onClose={() => setHistoryOpen(false)} />}
      {experimentsOpen && (
        <ExperimentsDrawer onClose={() => setExperimentsOpen(false)} />
      )}
    </div>
  );
}
