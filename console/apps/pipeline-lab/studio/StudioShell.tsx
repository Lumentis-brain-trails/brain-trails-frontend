"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { Button, ErrorBanner, Spinner, cn } from "@/components/ui";
import { useErrorText } from "@console/components/useErrorText";
import { ComputeRunnersModal, RemoteRunBanner } from "./ComputeRunnersModal";
import { validateDag } from "./lib/dag";
import type { ComputeTargetOut } from "./lib/types";
import {
  STUDIO_TABS,
  graphResultOf,
  runIsActive,
  type StudioTab,
} from "./lib/studio";
import { CohortTab } from "./CohortTab";
import { CommunityTab } from "./CommunityTab";
import { CompassTab } from "./CompassTab";
import { DagCanvasTab } from "./DagCanvasTab";
import { useStudio } from "./StudioContext";
import { TablesTab } from "./TablesTab";
import { VisualizationsTab } from "./VisualizationsTab";

const TAB_BODY: Record<StudioTab, () => React.ReactNode> = {
  cohort: () => <CohortTab />,
  canvas: () => <DagCanvasTab />,
  figures: () => <VisualizationsTab />,
  tables: () => <TablesTab />,
  community: () => <CommunityTab />,
};

/** Status pill for a run: queued, running, done or failed. */
export function RunStatusPill({ status }: { status: string }) {
  const t = useTranslations("console.pipelineLab.studio.status");
  const known = ["queued", "running", "done", "failed"].includes(status);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium",
        status === "done" &&
          "border-emerald-500/30 bg-emerald-500/15 text-emerald-400",
        status === "failed" &&
          "border-rose-500/30 bg-rose-500/15 text-rose-400",
        (status === "queued" || status === "running") &&
          "border-sky-500/30 bg-sky-500/15 text-sky-300"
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
  const { runs, runId, setRunId, setExperiment, setStage, setTab } =
    useStudio();
  return (
    <aside
      aria-label={t("title")}
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-hairline-strong bg-surface/95 shadow-2xl backdrop-blur-xl"
    >
      <div className="flex items-center justify-between border-b border-hairline px-4 py-3.5">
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
                setStage("workspace");
                setTab("figures");
                onClose();
              }}
              className={cn(
                "w-full px-4 py-3 text-left transition-colors hover:bg-surface-2",
                r.id === runId && "bg-surface-3/70"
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

/** Account-synced saved experiments drawer. */
function ExperimentsDrawer({ onClose }: { onClose: () => void }) {
  const t = useTranslations("console.pipelineLab.studio.experiments");
  const { saved, savedId, openExperiment, removeSaved } = useStudio();
  return (
    <aside
      aria-label={t("title")}
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-hairline-strong bg-surface/95 shadow-2xl backdrop-blur-xl"
    >
      <div className="flex items-center justify-between gap-2 border-b border-hairline px-4 py-3.5">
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
      <ul className="flex-1 overflow-y-auto pt-2">
        {saved.length === 0 && (
          <li className="px-4 py-6 text-sm text-ink-2">{t("empty")}</li>
        )}
        {saved.map((e) => (
          <li
            key={e.id}
            className={cn(
              "flex items-center gap-2 border-b border-hairline px-4 py-3 transition-colors hover:bg-surface-2/60",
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
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-medium">
                  {e.title || t("untitled")}
                </span>
                <span className="shrink-0 rounded-full border border-hairline px-2 py-0.5 text-[10px] text-ink-3">
                  {e.synced ? t("cloudBadge") : t("localBadge")}
                </span>
              </div>
              <span className="mt-0.5 block text-[12px] text-ink-3">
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
 * Lumentis Studio IDE shell: full-page Setup stage first (before any tabs appear),
 * transitioning after setup into a clean, tailored five-tab Working Mode.
 */
export function StudioShell() {
  const t = useTranslations("console.pipelineLab.studio");
  const errorText = useErrorText();
  const {
    client,
    env,
    experiment,
    setExperiment,
    stage,
    setStage,
    tab,
    setTab,
    run,
    submit,
    submitting,
    submitError,
    dirty,
    savedId,
    saving,
    save,
  } = useStudio();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [experimentsOpen, setExperimentsOpen] = useState(false);
  const [computeOpen, setComputeOpen] = useState(false);

  const computeTargets = useQuery({
    queryKey: ["studio-compute-targets", env],
    queryFn: () => client.get<ComputeTargetOut[]>("lab/compute-targets"),
    enabled: env !== null,
  });
  const activeTarget = Array.isArray(computeTargets.data)
    ? computeTargets.data.find((ct) => ct.id === experiment.compute_target_id)
    : undefined;

  const issues = useMemo(
    () => validateDag(experiment.steps, experiment.question?.kind ?? "explore"),
    [experiment.steps, experiment.question?.kind]
  );

  const active = runIsActive(run);
  const result = graphResultOf(run);

  useEffect(() => {
    if (stage !== "workspace") return;
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        if (!submitting && issues.length === 0) submit();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        save();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stage, submit, submitting, save, issues.length]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-x-clip bg-canvas text-ink">
      {/* Ambient dreamy sci-fi aurora orbs (Brain Trails blurred-blob aesthetic) */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-0 overflow-hidden"
      >
        <div
          className="studio-orb-a absolute -top-32 -left-24 h-[30rem] w-[30rem] rounded-full opacity-20 blur-[110px]"
          style={{
            background:
              "radial-gradient(circle, var(--trail-b) 0%, transparent 70%)",
          }}
        />
        <div
          className="studio-orb-b absolute top-1/4 -right-32 h-[34rem] w-[34rem] rounded-full opacity-18 blur-[120px]"
          style={{
            background:
              "radial-gradient(circle, var(--trail-c) 0%, transparent 70%)",
          }}
        />
        <div
          className="studio-orb-c absolute -bottom-36 left-1/3 h-[28rem] w-[28rem] rounded-full opacity-16 blur-[115px]"
          style={{
            background:
              "radial-gradient(circle, var(--trail-a) 0%, var(--trail-d) 55%, transparent 75%)",
          }}
        />
      </div>

      {stage === "setup" ? (
        <>
          <header className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-6 sm:py-5 md:px-10">
            <span className="font-display shrink-0 bg-[linear-gradient(90deg,var(--trail-a),var(--trail-b)_33%,var(--trail-c)_66%,var(--trail-d))] bg-clip-text text-lg leading-tight font-bold tracking-tight text-transparent sm:text-2xl md:text-3xl">
              {t("eyebrow")}
            </span>
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {(savedId !== null || dirty) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setStage("workspace")}
                >
                  {t("resumeWorkspace")}
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setExperimentsOpen(true)}
              >
                {t("experiments.button")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setHistoryOpen(true)}
              >
                {t("historyButton")}
              </Button>
            </div>
          </header>
          <main className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3 pb-12 sm:px-6 md:px-10">
            <div className="my-auto w-full">
              <CompassTab />
            </div>
          </main>
        </>
      ) : (
        <>
          <header className="relative z-10 shrink-0 border-b border-hairline/70 bg-surface/75 backdrop-blur-xl">
            <div className="flex flex-wrap items-center gap-2 px-4 py-3 md:gap-2.5 md:px-6">
              <div className="flex w-full min-w-0 items-center gap-2 sm:mr-auto sm:w-auto sm:gap-2.5">
                <span className="font-display shrink-0 bg-[linear-gradient(90deg,var(--trail-a),var(--trail-b)_33%,var(--trail-c)_66%,var(--trail-d))] bg-clip-text text-lg leading-tight font-bold tracking-tight text-transparent sm:text-xl md:text-2xl">
                  {t("eyebrow")}
                </span>
                <span aria-hidden className="text-hairline-strong">
                  /
                </span>
                <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-initial">
                  <input
                    aria-label={t("experiments.nameLabel")}
                    value={experiment.title ?? ""}
                    placeholder={t("untitled")}
                    onChange={(e) =>
                      setExperiment({ ...experiment, title: e.target.value })
                    }
                    className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-[14px] font-medium text-ink outline-none placeholder:text-ink-3 hover:border-hairline hover:bg-surface-2 focus:border-hairline-strong focus:bg-surface-2 sm:w-56 md:w-72"
                  />
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
                      saving
                        ? "bg-surface-2 text-ink-2"
                        : dirty
                          ? "bg-amber-500/15 text-amber-400"
                          : savedId
                            ? "bg-emerald-500/12 text-emerald-400"
                            : "text-ink-3"
                    )}
                  >
                    {saving
                      ? t("experiments.saving")
                      : dirty
                        ? t("experiments.unsaved")
                        : savedId
                          ? t("experiments.saved")
                          : null}
                  </span>
                </div>
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setStage("setup")}
              >
                {t("newSetup")}
              </Button>

              <button
                type="button"
                onClick={() => setTab("canvas")}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-colors",
                  issues.length === 0
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/15"
                    : "border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/20"
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    issues.length === 0 ? "bg-emerald-400" : "bg-amber-400"
                  )}
                />
                {issues.length === 0
                  ? t("readyBadge", { steps: experiment.steps.length })
                  : t("issuesBadge", { n: issues.length })}
              </button>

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
                disabled={(!dirty && savedId !== null) || saving}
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
              <button
                type="button"
                data-testid="compute-target-button"
                onClick={() => setComputeOpen(true)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-colors",
                  activeTarget
                    ? "border-[var(--trail-b)]/50 bg-[var(--trail-b)]/15 text-ink hover:bg-[var(--trail-b)]/22"
                    : "border-hairline-strong bg-surface-2/70 text-ink-2 hover:bg-surface-2 hover:text-ink"
                )}
              >
                <span>
                  {activeTarget
                    ? t("compute.headerActive", { name: activeTarget.name })
                    : t("compute.headerDefault")}
                </span>
              </button>
              {run && <RunStatusPill status={run.status} />}
              <Button
                size="sm"
                onClick={submit}
                disabled={
                  submitting || env === null || active || issues.length > 0
                }
                title={t("runShortcut")}
                className="shadow-sm"
              >
                {submitting || active ? <Spinner /> : null}
                {t("run")}
              </Button>
            </div>

            <div className="px-4 pb-3 md:px-6">
              <nav
                role="tablist"
                aria-label={t("tabsLabel")}
                className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-hairline bg-surface-2/75 p-1 backdrop-blur-md"
              >
                {STUDIO_TABS.map((id) => {
                  const selected = tab === id;
                  const isResultTab = id === "figures" || id === "tables";
                  const hasDot = isResultTab && result !== null;
                  const subdued =
                    isResultTab && result === null && !active && !selected;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setTab(id)}
                      className={cn(
                        "relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-all",
                        selected
                          ? "bg-surface text-ink shadow-[0_0_20px_rgba(56,189,248,0.18)] ring-1 ring-[var(--trail-b)]/50"
                          : subdued
                            ? "text-ink-3 hover:bg-surface/40 hover:text-ink-2"
                            : "text-ink-2 hover:bg-surface/50 hover:text-ink"
                      )}
                    >
                      {t(`tabs.${id}`)}
                      {id === "canvas" && (
                        <span className="rounded-full bg-surface-3 px-1.5 py-0.2 text-[10px] tabular-nums text-ink-2">
                          {experiment.steps.length}
                        </span>
                      )}
                      {hasDot && (
                        <span
                          aria-hidden
                          className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                        />
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
          </header>

          {run && <RemoteRunBanner run={run} />}

          {active && (
            <div className="flex items-center justify-between gap-3 border-b border-sky-500/20 bg-sky-500/10 px-4 py-2 text-[13px] text-sky-200 md:px-6">
              <div className="flex items-center gap-2">
                <Spinner className="h-3.5 w-3.5" />
                <span>{t("runActiveBanner", { env: env ?? "—" })}</span>
              </div>
              {run && <RunStatusPill status={run.status} />}
            </div>
          )}

          {run?.status === "done" && tab !== "figures" && tab !== "tables" && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-500/25 bg-emerald-500/10 px-4 py-2 text-[13px] md:px-6">
              <span className="font-medium text-emerald-300">
                {t("runFinishedBanner")}
              </span>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setTab("figures")}
                >
                  {t("viewFigures")}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setTab("tables")}
                >
                  {t("viewTables")}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setTab("community")}
                >
                  {t("viewPaper")}
                </Button>
              </div>
            </div>
          )}

          {submitError ? (
            <div className="px-4 pt-4 md:px-6">
              <ErrorBanner message={errorText(submitError)} />
            </div>
          ) : null}
          {run?.status === "failed" && run.error && (
            <div className="px-4 pt-4 md:px-6">
              <ErrorBanner message={t("runFailed", { error: run.error })} />
            </div>
          )}
          <main
            role="tabpanel"
            className="min-h-0 flex-1 overflow-auto px-4 py-5 md:px-6"
          >
            {TAB_BODY[tab]()}
          </main>
        </>
      )}
      {historyOpen && <HistoryDrawer onClose={() => setHistoryOpen(false)} />}
      {experimentsOpen && (
        <ExperimentsDrawer onClose={() => setExperimentsOpen(false)} />
      )}
      {computeOpen && (
        <ComputeRunnersModal onClose={() => setComputeOpen(false)} />
      )}
    </div>
  );
}
