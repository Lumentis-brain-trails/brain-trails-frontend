"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import {
  Button,
  ErrorBanner,
  Field,
  Input,
  Select,
  Spinner,
  Textarea,
  cn,
} from "@/components/ui";
import { useErrorText } from "@console/components/useErrorText";
import type {
  ArchitectIn,
  ArchitectOut,
  BrainstormIn,
  BrainstormOut,
  CatalogOut,
  DatasetOut,
  LabGraphExperiment,
  LabRun,
} from "./lib/types";
import {
  applyExperimentVariations,
  buildArchitectSubscriptionPrompt,
  buildCompassPipeline,
  buildGoalFunnelPipeline,
  callDirectLlm,
  guidedBrainstormTurn,
  loadLlmSettings,
  parseArchitectResponseJson,
  saveLlmSettings,
  STRATEGIES_BY_GOAL,
  SUBSCRIPTION_WEB_TARGETS,
  type CleaningCare,
  type CohortCare,
  type CompassAnswers,
  type CompassDataMode,
  type CompassDesign,
  type CompassGoal,
  type FunnelStrategyId,
  type GuidedBrainstormCopy,
  type HumanGoalId,
  type LlmProvider,
  type LocalLlmSettings,
  type ProofVariation,
} from "./lib/compass";
import {
  STARTER_PIPELINES,
  STEP_META,
  adaptExperimentForTabularDataset,
} from "./lib/dag";
import { DatasetModal } from "./CohortTab";
import { CATEGORY_TINT } from "./PipelineCanvas";
import { CopyButton, Modal, Panel } from "./shared";
import { useStudio } from "./StudioContext";

const GOALS: CompassGoal[] = [
  "oscillations",
  "connectivity",
  "erp",
  "foundation_decode",
  "topology",
  "longitudinal_lmm",
];
const DATA_MODES: CompassDataMode[] = ["stored_fast", "raw_signal"];
const DESIGNS: CompassDesign[] = [
  "paired_ab",
  "multi_condition",
  "repeated_covariates",
];
const PROVIDERS: LlmProvider[] = ["openai_compat", "anthropic", "gemini"];

interface Proposal {
  config: LabGraphExperiment;
  rationale: { step_id: string; why: string }[];
}

function ProposalView({
  proposal,
  onUse,
}: {
  proposal: Proposal;
  onUse: () => void;
}) {
  const t = useTranslations("console.pipelineLab.studio.compass");
  return (
    <div className="mt-4 space-y-3 rounded-xl border border-hairline bg-surface p-4">
      <div className="text-sm font-semibold">{proposal.config.title}</div>
      <ol className="space-y-1.5 text-[13px] text-ink">
        {proposal.config.steps.map((s) => (
          <li key={s.id}>
            <span className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[12px] text-ink-2">
              {s.id}
            </span>{" "}
            · <span className="font-medium">{s.kind}</span>
            {proposal.rationale.find((r) => r.step_id === s.id)?.why && (
              <span className="text-ink-2">
                {" — "}
                {proposal.rationale.find((r) => r.step_id === s.id)?.why}
              </span>
            )}
          </li>
        ))}
      </ol>
      <Button size="sm" onClick={onUse}>
        {t("useOnCanvas")}
      </Button>
    </div>
  );
}

/** Browser-only settings for a BYOK or self-hosted (Jev, vLLM, Ollama) model. */
function LlmSettingsModal({
  settings,
  onSave,
  onClose,
}: {
  settings: LocalLlmSettings;
  onSave: (s: LocalLlmSettings) => void;
  onClose: () => void;
}) {
  const t = useTranslations("console.pipelineLab.studio.compass.llm");
  const [draft, setDraft] = useState(settings);
  return (
    <Modal title={t("title")} onClose={onClose}>
      <p className="mb-4 text-[13px] text-ink-2">{t("privacy")}</p>
      <div className="space-y-3">
        <Field label={t("provider")}>
          <Select
            value={draft.provider}
            onChange={(e) =>
              setDraft({ ...draft, provider: e.target.value as LlmProvider })
            }
          >
            {PROVIDERS.map((p) => (
              <option key={p} value={p}>
                {t(`providers.${p}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("baseUrl")}>
          <Input
            value={draft.baseUrl}
            onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
          />
        </Field>
        <Field label={t("model")}>
          <Input
            value={draft.model}
            onChange={(e) => setDraft({ ...draft, model: e.target.value })}
          />
        </Field>
        <Field label={t("apiKey")} hint={t("apiKeyHint")}>
          <Input
            type="password"
            autoComplete="off"
            value={draft.apiKey}
            onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
          />
        </Field>
        <Button
          onClick={() => {
            onSave(draft);
            onClose();
          }}
        >
          {t("save")}
        </Button>
      </div>
    </Modal>
  );
}

/**
 * Tab 1: Start Launchpad (5 visual one-click starter pipelines), guided 3-question
 * Pipeline Compass, AI Pipeline Architect (server, BYOK / local Jev, or personal chat
 * subscription), and official blueprints.
 */
export function CompassTab() {
  const t = useTranslations("console.pipelineLab.studio.compass");
  const tc = useTranslations("console.pipelineLab.studio.canvas");
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  const [answers, setAnswers] = useState<CompassAnswers>({
    goal: "oscillations",
    dataMode: "stored_fast",
    design: "paired_ab",
    conditionA: "",
    conditionB: "",
  });
  const recommendation = useMemo(
    () => buildCompassPipeline(answers),
    [answers]
  );

  const [prompt, setPrompt] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [schemaHint, setSchemaHint] = useState("");
  const [settings, setSettings] = useState<LocalLlmSettings>(() =>
    loadLlmSettings(
      typeof window === "undefined" ? undefined : window.localStorage
    )
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pasted, setPasted] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [view, setView] = useState<"hero" | "funnel" | "copilot" | "starters">(
    "hero"
  );
  const [manualOpen, setManualOpen] = useState(false);
  const [funnelGoal, setFunnelGoal] = useState<HumanGoalId>("compare_tasks");
  const [funnelStrategy, setFunnelStrategy] =
    useState<FunnelStrategyId>("rhythms_attention");
  const [funnelCondA, setFunnelCondA] = useState("");
  const [funnelCondB, setFunnelCondB] = useState("");
  const [funnelRaw, setFunnelRaw] = useState(false);
  const [funnelConfounders, setFunnelConfounders] = useState(false);
  const [activeExplainKey, setActiveExplainKey] = useState<string | null>(null);
  const [chatLog, setChatLog] = useState<
    { role: "user" | "assistant"; content: string }[]
  >([]);
  const [chatOptions, setChatOptions] = useState<
    { label: string; value: string }[]
  >([]);
  const [chatProposal, setChatProposal] = useState<Proposal | null>(null);
  const [chatInput, setChatInput] = useState("");
  const [datasetModalMode, setDatasetModalMode] = useState<
    "public" | "custom" | null
  >(null);

  const {
    client,
    env,
    options,
    experiment,
    setExperiment,
    setStage,
    setTab,
    setRunId,
  } = useStudio();

  const datasets = useQuery({
    queryKey: ["studio-datasets", env],
    queryFn: () => client.get<DatasetOut[]>("lab/datasets"),
    enabled: env !== null,
  });
  const datasetsList = Array.isArray(datasets.data) ? datasets.data : [];
  const activeDataset =
    datasetsList.find((d) => d.id === experiment.dataset_id) ?? null;

  const blockKinds = activeDataset
    ? activeDataset.labels
    : (options?.block_kinds ?? []).map((o) => o.value);
  const blockLabels = (options?.block_labels ?? []).map((o) => o.value);
  const condA = blockKinds[0] ?? "baseline";
  const condB = blockKinds[1] ?? "gonogo";

  const funnelExperiment = buildGoalFunnelPipeline({
    goal: funnelGoal,
    strategy: funnelStrategy,
    conditionA: funnelCondA || condA,
    conditionB: funnelCondB || condB,
    rawSignal: funnelRaw,
    controlConfounders: funnelConfounders,
  });

  // Lookup plain-language hover/click explanations for Co-Pilot option buttons
  const optionExplainByLabel: Record<string, string> = {
    [t("goals.oscillations")]: t("explainers.oscillations"),
    [t("goals.connectivity")]: t("explainers.connectivity"),
    [t("goals.erp")]: t("explainers.erp"),
    [t("goals.foundation_decode")]: t("explainers.foundation_decode"),
    [t("goals.topology")]: t("explainers.topology"),
    [t("goals.longitudinal_lmm")]: t("explainers.longitudinal_lmm"),
    [t("copilotFlow.cohorts.usable")]: t("explainers.cohort_usable"),
    [t("copilotFlow.cohorts.good_only")]: t("explainers.cohort_good"),
    [t("copilotFlow.cohorts.include_internal")]: t(
      "explainers.cohort_internal"
    ),
    [t("designs.paired_ab")]: t("explainers.paired_ab"),
    [t("designs.multi_condition")]: t("explainers.multi_condition"),
    [t("designs.repeated_covariates")]: t("explainers.repeated_covariates"),
    [t("copilotFlow.cleanings.stored_fast")]: t("explainers.stored_fast"),
    [t("copilotFlow.cleanings.raw_gentle")]: t("explainers.raw_gentle"),
    [t("copilotFlow.cleanings.raw_strict")]: t("explainers.raw_strict"),
    [t("copilotFlow.proofs.hypothesis_stats")]: t("explainers.proof_stats"),
    [t("copilotFlow.proofs.mixed_covariates")]: t("explainers.proof_mixed"),
    [t("copilotFlow.proofs.linear_ml")]: t("explainers.proof_linear_ml"),
    [t("copilotFlow.proofs.nonlinear_ml")]: t("explainers.proof_nonlinear_ml"),
  };

  const flowCopy: GuidedBrainstormCopy = {
    welcome: t("copilotFlow.welcome"),
    askCohort: t("copilotFlow.askCohort"),
    askDesign: t("copilotFlow.askDesign"),
    askCleaning: t("copilotFlow.askCleaning"),
    askProof: t("copilotFlow.askProof"),
    readyReply: t("copilotFlow.readyReply"),
    refineRaw: t("copilotFlow.refineRaw"),
    refineStored: t("copilotFlow.refineStored"),
    refineCovariates: t("copilotFlow.refineCovariates"),
    refinePaired: t("copilotFlow.refinePaired", { a: condA, b: condB }),
    goals: {
      oscillations: t("goals.oscillations"),
      connectivity: t("goals.connectivity"),
      erp: t("goals.erp"),
      foundation_decode: t("goals.foundation_decode"),
      topology: t("goals.topology"),
      longitudinal_lmm: t("goals.longitudinal_lmm"),
    },
    cohorts: {
      usable: t("copilotFlow.cohorts.usable"),
      good_only: t("copilotFlow.cohorts.good_only"),
      include_internal: t("copilotFlow.cohorts.include_internal"),
    },
    designs: {
      paired_ab: t("designs.paired_ab"),
      multi_condition: t("designs.multi_condition"),
      repeated_covariates: t("designs.repeated_covariates"),
    },
    cleanings: {
      stored_fast: t("copilotFlow.cleanings.stored_fast"),
      raw_gentle: t("copilotFlow.cleanings.raw_gentle"),
      raw_strict: t("copilotFlow.cleanings.raw_strict"),
    },
    proofs: {
      hypothesis_stats: t("copilotFlow.proofs.hypothesis_stats"),
      mixed_covariates: t("copilotFlow.proofs.mixed_covariates"),
      linear_ml: t("copilotFlow.proofs.linear_ml"),
      nonlinear_ml: t("copilotFlow.proofs.nonlinear_ml"),
    },
  };

  const brainstorm = useMutation({
    mutationFn: async (
      msgs: { role: "user" | "assistant"; content: string }[]
    ): Promise<BrainstormOut> => {
      try {
        const out = await client.post<BrainstormOut>("lab/brainstorm", {
          messages: msgs,
          available_labels: blockKinds,
        } satisfies BrainstormIn);
        // Live Claude Sonnet answer from bt-ops: return verbatim; otherwise use localized guided flow.
        if (out && typeof out.reply === "string" && out.provider !== "guided") {
          return out;
        }
      } catch {
        // Fallback smoothly when bt-ops runs an older beta image without /lab/brainstorm (OPS-0005).
      }
      return guidedBrainstormTurn(msgs, blockKinds, flowCopy);
    },
    onSuccess: (out) => {
      setChatLog((prev) => [
        ...prev,
        { role: "assistant", content: out.reply },
      ]);
      setChatOptions(out.options ?? []);
      if (out.proposed_experiment) {
        setChatProposal({
          config: out.proposed_experiment as unknown as LabGraphExperiment,
          rationale: (out.rationale ?? []) as Proposal["rationale"],
        });
      }
    },
  });

  function startCopilot() {
    setView("copilot");
    setChatLog([]);
    setChatOptions([]);
    setChatProposal(null);
    brainstorm.mutate([]);
  }

  function sendCopilot(text: string) {
    const trimmed = text.trim();
    if (!trimmed || brainstorm.isPending) return;
    const next = [...chatLog, { role: "user" as const, content: trimmed }];
    setChatLog(next);
    setChatInput("");
    setChatOptions([]);
    brainstorm.mutate(next);
  }

  const catalog = useQuery({
    queryKey: ["studio-catalog", env],
    queryFn: () => client.get<CatalogOut>("lab/catalog"),
    enabled: env !== null,
  });

  const quickRun = useMutation({
    mutationFn: (cfg: LabGraphExperiment) =>
      client.post<LabRun>("lab/runs", cfg),
    onSuccess: (created, cfg) => {
      setExperiment(cfg);
      queryClient.setQueryData(["studio-run", env, created.id], created);
      setRunId(created.id);
      void queryClient.invalidateQueries({ queryKey: ["studio-runs", env] });
      setStage("workspace");
      setTab("figures");
    },
  });

  const architect = useMutation({
    mutationFn: (body: ArchitectIn) =>
      client.post<ArchitectOut>("lab/architect", body),
    onSuccess: (out) => {
      setSchemaHint(out.llm_architect_schema_hint);
      setProposal({
        config: out.config as unknown as LabGraphExperiment,
        rationale: out.rationale as Proposal["rationale"],
      });
    },
  });

  const direct = useMutation({
    mutationFn: async () => {
      const text = await callDirectLlm(
        settings,
        buildArchitectSubscriptionPrompt(prompt, schemaHint, blockKinds),
        prompt
      );
      return parseArchitectResponseJson(text);
    },
    onSuccess: (parsed) => setProposal(parsed),
  });

  function use(config: LabGraphExperiment) {
    const next = activeDataset
      ? adaptExperimentForTabularDataset(
          { ...config, dataset_id: activeDataset.id },
          activeDataset
        )
      : { ...config, dataset_id: experiment.dataset_id ?? null };
    setExperiment(next);
    setStage("workspace");
    setTab("canvas");
  }

  const subscriptionPrompt = buildArchitectSubscriptionPrompt(
    prompt || t("architect.placeholder"),
    schemaHint,
    blockKinds
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      {/* Stage 0: Data Description & Source Setup BEFORE Experiment Setup */}
      <section className="mx-auto max-w-4xl rounded-2xl border border-hairline bg-surface/70 px-4 py-3.5 shadow-md backdrop-blur-xl sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10.5px] font-bold tracking-wider text-emerald-400 uppercase">
                {t("dataSetup.eyebrow")}
              </span>
              <span className="text-[13px] font-semibold text-ink">
                {activeDataset
                  ? activeDataset.name
                  : t("dataSetup.archiveName", { env: env ?? "—" })}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-ink-2">
              {activeDataset ? (
                <>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-medium text-emerald-300">
                    {t("dataSetup.tabularTag", {
                      people: activeDataset.n_people,
                      rows: activeDataset.n_rows,
                      features: activeDataset.feature_names.length,
                    })}
                  </span>
                  {activeDataset.labels.length > 0 && (
                    <span className="rounded-full border border-hairline bg-surface-2 px-2.5 py-0.5">
                      {t("dataSetup.conditionsTag", {
                        list: activeDataset.labels.slice(0, 3).join(" vs "),
                      })}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-medium text-emerald-300">
                    {t("dataSetup.rawCapTag")}
                  </span>
                  <span className="rounded-full border border-hairline bg-surface-2 px-2.5 py-0.5">
                    {t("dataSetup.archiveCounts", {
                      consented: options?.research_recordings ?? 0,
                      total: options?.recordings ?? 0,
                    })}
                  </span>
                  {options &&
                    options.research_recordings === 0 &&
                    options.recordings > 0 &&
                    (experiment.filters?.research_consent_only ?? true) && (
                      <button
                        type="button"
                        onClick={() =>
                          setExperiment({
                            ...experiment,
                            filters: {
                              max_recordings:
                                experiment.filters?.max_recordings ?? 50,
                              ...experiment.filters,
                              research_consent_only: false,
                            },
                          })
                        }
                        className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 font-medium text-amber-200 hover:bg-amber-500/25"
                      >
                        {t("dataSetup.unlockInternal")}
                      </button>
                    )}
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {datasetsList.length > 0 && (
              <Select
                aria-label={t("dataSetup.switchAria")}
                className="h-8 w-44 text-[12px]"
                value={experiment.dataset_id ?? ""}
                onChange={(e) => {
                  const id = e.target.value || null;
                  if (!id) {
                    setExperiment({ ...experiment, dataset_id: null });
                    return;
                  }
                  const ds = datasetsList.find((d) => d.id === id);
                  if (ds) {
                    setExperiment(
                      adaptExperimentForTabularDataset(experiment, ds)
                    );
                  }
                }}
              >
                <option value="">
                  {t("dataSetup.archiveName", { env: env ?? "—" })}
                </option>
                {datasetsList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setDatasetModalMode("public")}
            >
              {t("dataSetup.fetchPublic")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setStage("workspace");
                setTab("cohort");
              }}
            >
              {t("hero.exploreDataset")}
            </Button>
          </div>
        </div>
      </section>

      {/* Full-page Setup Hero (before any workspace tabs appear) */}
      {view === "hero" && (
        <section className="relative mx-auto flex max-w-3xl flex-col items-center rounded-3xl border border-hairline bg-surface/65 px-5 py-9 text-center shadow-[0_16px_64px_rgba(0,0,0,0.28)] backdrop-blur-2xl sm:px-10 sm:py-14 md:px-14 md:py-20">
          <h1 className="font-display max-w-2xl bg-[linear-gradient(120deg,var(--ink),var(--trail-b)_65%,var(--trail-c))] bg-clip-text text-2xl leading-tight font-bold tracking-tight text-transparent sm:text-3xl md:text-5xl">
            {t("hero.title")}
          </h1>
          <p className="mt-3.5 max-w-xl text-[14px] leading-relaxed text-ink-2 sm:mt-4 sm:text-[15px]">
            {t("hero.subtitle")}
          </p>
          <div className="mt-7 flex w-full flex-col items-stretch justify-center gap-2.5 sm:mt-8 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            <Button
              size="lg"
              onClick={startCopilot}
              className="w-full rounded-full px-7 shadow-[0_0_32px_rgba(56,189,248,0.28)] sm:w-auto"
            >
              {t("hero.start")}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              onClick={() => setView("funnel")}
              className="w-full rounded-full sm:w-auto"
            >
              {t("hero.guidedFunnel")}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              onClick={() => {
                setStage("workspace");
                setTab("cohort");
              }}
              className="w-full rounded-full sm:w-auto"
            >
              {t("hero.exploreDataset")}
            </Button>
            <Button
              size="lg"
              variant="ghost"
              onClick={() => setView("starters")}
              className="w-full rounded-full sm:w-auto"
            >
              {t("hero.browseStarters")}
            </Button>
            <Button
              size="lg"
              variant="ghost"
              onClick={() => {
                setStage("workspace");
                setTab("canvas");
              }}
              className="w-full rounded-full sm:w-auto"
            >
              {t("hero.blankCanvas")}
            </Button>
          </div>
        </section>
      )}

      {view === "funnel" && (
        <Panel
          title={t("funnel.title")}
          subtitle={t("funnel.subtitle")}
          className="mx-auto max-w-4xl"
          action={
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={startCopilot}>
                {t("hero.copilotTitle")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setView("hero")}>
                {t("hero.backToStart")}
              </Button>
            </div>
          }
        >
          <div className="space-y-6">
            {/* Step 1: Coarse Human Goal (zero EEG jargon + hover/click plain-language explainers) */}
            <div>
              <div className="mb-2 text-[12px] font-semibold tracking-wide text-[var(--trail-b)] uppercase">
                {t("funnel.step1")}
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {(
                  [
                    "compare_tasks",
                    "predict_recognition",
                    "track_change",
                    "discover_states",
                  ] as const
                ).map((gid) => {
                  const selected = funnelGoal === gid;
                  const expKey = `goal:${gid}`;
                  const showInfo = activeExplainKey === expKey;
                  return (
                    <div
                      key={gid}
                      onMouseEnter={() => setActiveExplainKey(expKey)}
                      onMouseLeave={() =>
                        setActiveExplainKey((k) => (k === expKey ? null : k))
                      }
                      className={cn(
                        "relative rounded-2xl border p-3.5 transition-colors",
                        selected
                          ? "border-[var(--trail-b)] bg-[var(--trail-b)]/10 shadow-[0_0_24px_rgba(56,189,248,0.12)]"
                          : "border-hairline bg-surface hover:border-hairline-strong"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setFunnelGoal(gid);
                            setFunnelStrategy(STRATEGIES_BY_GOAL[gid][0]);
                          }}
                          className="flex-1 text-left"
                        >
                          <div className="text-[13.5px] font-semibold text-ink">
                            {t(`funnel.goals.${gid}.title`)}
                          </div>
                          <div className="mt-1 text-[12px] leading-snug text-ink-2">
                            {t(`funnel.goals.${gid}.sub`)}
                          </div>
                        </button>
                        <button
                          type="button"
                          aria-label={t("funnel.explainAria")}
                          onClick={() =>
                            setActiveExplainKey((k) =>
                              k === expKey ? null : expKey
                            )
                          }
                          className="shrink-0 rounded-full border border-hairline bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2 hover:border-[var(--trail-b)] hover:text-ink"
                        >
                          ?
                        </button>
                      </div>
                      {showInfo && (
                        <p className="pointer-events-none absolute inset-x-0 top-full z-30 mt-1.5 rounded-xl border border-[var(--trail-b)]/45 bg-surface/98 p-3 text-[12px] leading-relaxed text-ink shadow-2xl backdrop-blur-xl">
                          {t(`funnel.goals.${gid}.explain`)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Analytical Lens (multiple valid strategies for the chosen human goal) */}
            <div>
              <div className="mb-2 text-[12px] font-semibold tracking-wide text-[var(--trail-c)] uppercase">
                {t("funnel.step2")}
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {STRATEGIES_BY_GOAL[funnelGoal].map((sid) => {
                  const selected = funnelStrategy === sid;
                  const expKey = `strat:${sid}`;
                  const showInfo = activeExplainKey === expKey;
                  return (
                    <div
                      key={sid}
                      onMouseEnter={() => setActiveExplainKey(expKey)}
                      onMouseLeave={() =>
                        setActiveExplainKey((k) => (k === expKey ? null : k))
                      }
                      className={cn(
                        "relative rounded-2xl border p-3.5 transition-colors",
                        selected
                          ? "border-[var(--trail-c)] bg-[var(--trail-c)]/12"
                          : "border-hairline bg-surface hover:border-hairline-strong"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setFunnelStrategy(sid)}
                          className="flex-1 text-left"
                        >
                          <div className="text-[13px] font-semibold text-ink">
                            {t(`funnel.strategies.${sid}.title`)}
                          </div>
                          <div className="mt-1 text-[11.5px] leading-snug text-ink-2">
                            {t(`funnel.strategies.${sid}.sub`)}
                          </div>
                        </button>
                        <button
                          type="button"
                          aria-label={t("funnel.explainAria")}
                          onClick={() =>
                            setActiveExplainKey((k) =>
                              k === expKey ? null : expKey
                            )
                          }
                          className="shrink-0 rounded-full border border-hairline bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2 hover:border-[var(--trail-c)] hover:text-ink"
                        >
                          ?
                        </button>
                      </div>
                      {showInfo && (
                        <p className="pointer-events-none absolute inset-x-0 top-full z-30 mt-1.5 rounded-xl border border-[var(--trail-c)]/45 bg-surface/98 p-3 text-[12px] leading-relaxed text-ink shadow-2xl backdrop-blur-xl">
                          {t(`funnel.strategies.${sid}.explain`)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Step 3: Fine-Grained Study Variations */}
            <div className="rounded-2xl border border-hairline bg-surface/80 p-4">
              <div className="mb-3 text-[12px] font-semibold tracking-wide text-emerald-400 uppercase">
                {t("funnel.step3")}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("conditionA")}>
                  <Select
                    value={funnelCondA || condA}
                    onChange={(e) => setFunnelCondA(e.target.value)}
                  >
                    {(blockKinds.length > 0
                      ? blockKinds
                      : ["baseline", "gonogo", "rest"]
                    ).map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("conditionB")}>
                  <Select
                    value={funnelCondB || condB}
                    onChange={(e) => setFunnelCondB(e.target.value)}
                  >
                    {(blockKinds.length > 0
                      ? blockKinds
                      : ["gonogo", "baseline", "rest"]
                    ).map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-[12.5px]">
                <label className="flex items-center gap-2 text-ink">
                  <input
                    type="checkbox"
                    checked={funnelConfounders}
                    onChange={(e) => setFunnelConfounders(e.target.checked)}
                  />
                  <span>{t("funnel.confounders")}</span>
                </label>
                <label className="flex items-center gap-2 text-ink">
                  <input
                    type="checkbox"
                    checked={funnelRaw}
                    onChange={(e) => setFunnelRaw(e.target.checked)}
                  />
                  <span>{t("funnel.rawClean")}</span>
                </label>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3.5">
                <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-ink-2">
                  {funnelExperiment.steps.map((s, idx) => (
                    <span key={s.id} className="inline-flex items-center gap-1">
                      {idx > 0 && <span aria-hidden>→</span>}
                      <span className="rounded-full border border-hairline bg-surface-2 px-2.5 py-0.5 font-medium text-ink">
                        {tc(`stepNames.${s.kind}`)}
                      </span>
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => use(funnelExperiment)}>
                    {t("hero.openCanvas")}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={env === null || quickRun.isPending}
                    onClick={() => quickRun.mutate(funnelExperiment)}
                  >
                    {t("hero.runNow")}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </Panel>
      )}

      {view === "copilot" && (
        <Panel
          title={t("hero.copilotTitle")}
          subtitle={
            chatProposal
              ? t("customizer.readySub")
              : t("copilotFlow.progress", {
                  step: Math.min(
                    5,
                    chatLog.filter((m) => m.role === "user").length + 1
                  ),
                  total: 5,
                })
          }
          className="mx-auto max-w-4xl"
          action={
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setView("funnel")}
              >
                {t("hero.guidedFunnel")}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setSettingsOpen(true)}
              >
                {t("architect.ownModel")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setView("hero")}>
                {t("hero.backToStart")}
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="space-y-3">
              {chatLog.map((m, idx) => (
                <div
                  key={`${m.role}-${idx}`}
                  className={cn(
                    "max-w-[88%] rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed",
                    m.role === "user"
                      ? "ml-auto border border-[var(--trail-b)]/35 bg-[var(--trail-b)]/15 text-ink"
                      : "border border-hairline bg-surface-2/80 text-ink"
                  )}
                >
                  {m.content}
                </div>
              ))}
              {brainstorm.isPending && (
                <div className="inline-flex items-center gap-2 rounded-2xl border border-hairline bg-surface-2/70 px-4 py-2.5 text-[13px] text-ink-2">
                  <Spinner className="h-3.5 w-3.5" />
                  {t("hero.thinking")}
                </div>
              )}
              {brainstorm.error && (
                <ErrorBanner message={errorText(brainstorm.error)} />
              )}
            </div>

            {chatOptions.length > 0 && !brainstorm.isPending && (
              <div className="relative pt-1">
                <div className="flex flex-wrap gap-2">
                  {chatOptions.map((opt) => {
                    const explain = optionExplainByLabel[opt.label];
                    const expKey = `chat:${opt.label}`;
                    return (
                      <div
                        key={opt.label}
                        onMouseEnter={() =>
                          explain && setActiveExplainKey(expKey)
                        }
                        onMouseLeave={() =>
                          setActiveExplainKey((k) => (k === expKey ? null : k))
                        }
                        className="inline-flex items-center rounded-full border border-[var(--trail-b)]/40 bg-surface transition-colors hover:border-[var(--trail-b)] hover:bg-[var(--trail-b)]/15 hover:shadow-[0_0_18px_rgba(56,189,248,0.18)]"
                      >
                        <button
                          type="button"
                          onClick={() => sendCopilot(opt.value)}
                          className="px-4 py-2 text-left text-[12.5px] font-medium text-ink"
                        >
                          {opt.label}
                        </button>
                        {explain && (
                          <button
                            type="button"
                            aria-label={t("funnel.explainAria")}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setActiveExplainKey((k) =>
                                k === expKey ? null : expKey
                              );
                            }}
                            className="mr-1.5 rounded-full border border-hairline bg-surface-2 px-1.5 py-0.5 text-[10.5px] font-bold text-ink-2 hover:border-[var(--trail-b)] hover:text-ink"
                          >
                            ?
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                {activeExplainKey?.startsWith("chat:") &&
                  optionExplainByLabel[activeExplainKey.slice(5)] && (
                    <div className="pointer-events-none absolute inset-x-0 top-full z-30 mt-2 rounded-xl border border-[var(--trail-b)]/45 bg-surface/98 px-3.5 py-2.5 text-[12px] leading-relaxed text-ink shadow-2xl backdrop-blur-xl">
                      {optionExplainByLabel[activeExplainKey.slice(5)]}
                    </div>
                  )}
              </div>
            )}

            {chatProposal && (
              <div className="space-y-4 rounded-2xl border border-emerald-500/35 bg-surface/90 p-5 shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[14px] font-semibold text-emerald-300">
                      {t("hero.readyTitle")}
                    </div>
                    <p className="mt-0.5 text-[12px] text-ink-2">
                      {t("customizer.intro")}
                    </p>
                  </div>
                </div>

                {/* Plain-Language Step Walkthrough (zero raw developer IDs or bogus 4-sensor scalp claims) */}
                <ol className="grid gap-2 sm:grid-cols-2">
                  {chatProposal.config.steps.map((s, idx) => {
                    const cat = STEP_META[s.kind].category;
                    return (
                      <li
                        key={s.id}
                        className="rounded-xl border border-hairline bg-surface-2/70 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-[10px] font-bold tracking-wider uppercase"
                            style={{ color: CATEGORY_TINT[cat] }}
                          >
                            {`${String(idx + 1).padStart(2, "0")} · ${tc(`categories.${cat}`)}`}
                          </span>
                        </div>
                        <div className="mt-1 text-[13px] font-semibold text-ink">
                          {tc(`stepNames.${s.kind}`)}
                        </div>
                        <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-2">
                          {t(`plainSteps.${s.kind}`)}
                        </p>
                      </li>
                    );
                  })}
                </ol>

                {/* Live Interactive Variation Controls right inside the offered pipeline */}
                <div className="space-y-3.5 rounded-xl border border-hairline bg-surface-2/50 p-4">
                  <div className="text-[11.5px] font-semibold tracking-wider text-[var(--trail-b)] uppercase">
                    {t("customizer.heading")}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label={t("customizer.nameLabel")}>
                      <Input
                        value={chatProposal.config.title ?? ""}
                        placeholder={t("customizer.namePlaceholder")}
                        onChange={(e) =>
                          setChatProposal({
                            ...chatProposal,
                            config: applyExperimentVariations(
                              chatProposal.config,
                              { title: e.target.value }
                            ),
                          })
                        }
                      />
                    </Field>
                    <Field label={t("conditionA")}>
                      <Select
                        value={chatProposal.config.question?.a ?? condA}
                        onChange={(e) =>
                          setChatProposal({
                            ...chatProposal,
                            config: applyExperimentVariations(
                              chatProposal.config,
                              { mode: "ab", condA: e.target.value }
                            ),
                          })
                        }
                      >
                        {(blockKinds.length > 0
                          ? blockKinds
                          : ["baseline", "gonogo", "rest"]
                        ).map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={t("conditionB")}>
                      <Select
                        value={chatProposal.config.question?.b ?? condB}
                        onChange={(e) =>
                          setChatProposal({
                            ...chatProposal,
                            config: applyExperimentVariations(
                              chatProposal.config,
                              { mode: "ab", condB: e.target.value }
                            ),
                          })
                        }
                      >
                        {(blockKinds.length > 0
                          ? blockKinds
                          : ["gonogo", "baseline", "rest"]
                        ).map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>

                  {/* Cohort & Contact Quality Variation */}
                  <div>
                    <div className="mb-1.5 text-[11.5px] font-medium text-ink-2">
                      {t("customizer.cohortLabel")}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        ["usable", "good_only", "include_internal"] as const
                      ).map((ck: CohortCare) => {
                        const active =
                          ck === "include_internal"
                            ? chatProposal.config.filters
                                ?.research_consent_only === false
                            : ck === "good_only"
                              ? chatProposal.config.filters?.min_quality ===
                                "good"
                              : chatProposal.config.filters
                                  ?.research_consent_only !== false &&
                                chatProposal.config.filters?.min_quality !==
                                  "good";
                        return (
                          <button
                            key={ck}
                            type="button"
                            onClick={() =>
                              setChatProposal({
                                ...chatProposal,
                                config: applyExperimentVariations(
                                  chatProposal.config,
                                  { cohortCare: ck }
                                ),
                              })
                            }
                            className={cn(
                              "rounded-full border px-3 py-1 text-[11.5px] font-medium transition-colors",
                              active
                                ? "border-emerald-400/60 bg-emerald-500/15 text-ink"
                                : "border-hairline bg-surface text-ink-2 hover:text-ink"
                            )}
                          >
                            {t(`copilotFlow.cohorts.${ck}`)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Signal Cleaning Variation */}
                  <div>
                    <div className="mb-1.5 text-[11.5px] font-medium text-ink-2">
                      {t("customizer.cleaningLabel")}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        ["stored_fast", "raw_gentle", "raw_strict"] as const
                      ).map((cl: CleaningCare) => {
                        const prep = chatProposal.config.steps.find(
                          (s) => s.kind === "preprocess"
                        );
                        const active =
                          cl === "stored_fast"
                            ? !prep
                            : cl === "raw_strict"
                              ? Boolean(prep && prep.asr)
                              : Boolean(prep && !prep.asr);
                        return (
                          <button
                            key={cl}
                            type="button"
                            onClick={() =>
                              setChatProposal({
                                ...chatProposal,
                                config: applyExperimentVariations(
                                  chatProposal.config,
                                  { cleaning: cl }
                                ),
                              })
                            }
                            className={cn(
                              "rounded-full border px-3 py-1 text-[11.5px] font-medium transition-colors",
                              active
                                ? "border-[var(--trail-a)] bg-[var(--trail-a)]/15 text-ink"
                                : "border-hairline bg-surface text-ink-2 hover:text-ink"
                            )}
                          >
                            {t(`copilotFlow.cleanings.${cl}`)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Marker Representation Variation (when applicable) */}
                  {!chatProposal.config.steps.some(
                    (s) =>
                      s.kind === "erp" ||
                      s.kind === "connectivity" ||
                      s.kind === "graph"
                  ) && (
                    <div>
                      <div className="mb-1.5 text-[11.5px] font-medium text-ink-2">
                        {t("customizer.markersLabel")}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(["waves", "reve", "both"] as const).map((mm) => {
                          const enc = chatProposal.config.steps.find(
                            (s) => s.kind === "encode"
                          );
                          const hasSweep = Boolean(enc?.sweep?.model);
                          const active =
                            mm === "both"
                              ? hasSweep
                              : mm === "reve"
                                ? Boolean(
                                    enc && enc.model === "petrus" && !hasSweep
                                  )
                                : chatProposal.config.steps.some(
                                    (s) => s.kind === "spectral_neuro"
                                  );
                          return (
                            <button
                              key={mm}
                              type="button"
                              onClick={() =>
                                setChatProposal({
                                  ...chatProposal,
                                  config: applyExperimentVariations(
                                    chatProposal.config,
                                    { markerMode: mm }
                                  ),
                                })
                              }
                              className={cn(
                                "rounded-full border px-3 py-1 text-[11.5px] font-medium transition-colors",
                                active
                                  ? "border-[var(--trail-b)] bg-[var(--trail-b)]/15 text-ink"
                                  : "border-hairline bg-surface text-ink-2 hover:text-ink"
                              )}
                            >
                              {t(`customizer.markers.${mm}`)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Proof & Validation Variation */}
                  <div>
                    <div className="mb-1.5 text-[11.5px] font-medium text-ink-2">
                      {t("customizer.proofLabel")}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          "hypothesis_stats",
                          "mixed_covariates",
                          "linear_ml",
                          "nonlinear_ml",
                        ] as const
                      ).map((pv: ProofVariation) => {
                        const clf = chatProposal.config.steps.find(
                          (s) => s.kind === "classify"
                        );
                        const hasLmm = chatProposal.config.steps.some(
                          (s) => s.kind === "mixed_model"
                        );
                        const active =
                          pv === "nonlinear_ml"
                            ? clf?.classifier === "svm_rbf"
                            : pv === "linear_ml"
                              ? Boolean(clf && clf.classifier !== "svm_rbf")
                              : pv === "mixed_covariates"
                                ? hasLmm
                                : !clf && !hasLmm;
                        return (
                          <button
                            key={pv}
                            type="button"
                            onClick={() =>
                              setChatProposal({
                                ...chatProposal,
                                config: applyExperimentVariations(
                                  chatProposal.config,
                                  { proof: pv }
                                ),
                              })
                            }
                            className={cn(
                              "rounded-full border px-3 py-1 text-[11.5px] font-medium transition-colors",
                              active
                                ? "border-[var(--trail-d)] bg-[var(--trail-d)]/15 text-ink"
                                : "border-hairline bg-surface text-ink-2 hover:text-ink"
                            )}
                          >
                            {t(`copilotFlow.proofs.${pv}`)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <Button size="sm" onClick={() => use(chatProposal.config)}>
                    {t("hero.openCanvas")}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={env === null || quickRun.isPending}
                    onClick={() => quickRun.mutate(chatProposal.config)}
                  >
                    {t("hero.runNow")}
                  </Button>
                </div>
              </div>
            )}

            <form
              className="flex gap-2 pt-2"
              onSubmit={(e) => {
                e.preventDefault();
                sendCopilot(chatInput);
              }}
            >
              <Input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={t("hero.customPlaceholder")}
                className="flex-1"
              />
              <Button
                type="submit"
                size="sm"
                disabled={!chatInput.trim() || brainstorm.isPending}
              >
                {t("hero.send")}
              </Button>
            </form>
          </div>
        </Panel>
      )}

      {view === "starters" && (
        <>
          <Panel
            title={t("starters.title")}
            subtitle={t("starters.subtitle")}
            action={
              <Button size="sm" variant="ghost" onClick={() => setView("hero")}>
                {t("hero.backToStart")}
              </Button>
            }
          >
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              {STARTER_PIPELINES.map((starter) => {
                const built = starter.build();
                return (
                  <div
                    key={starter.id}
                    className="flex flex-col justify-between rounded-xl border border-hairline bg-surface p-4 transition-all hover:border-hairline-strong hover:shadow-md"
                  >
                    <div>
                      <div className="mb-2.5 flex flex-wrap items-center gap-1">
                        {starter.lanes.map((lane, idx) => (
                          <span
                            key={`${lane}-${idx}`}
                            className="inline-flex items-center gap-1 rounded-full border border-hairline px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase"
                            style={{ color: CATEGORY_TINT[lane] }}
                          >
                            {tc(`categories.${lane}`)}
                          </span>
                        ))}
                      </div>
                      <h3 className="text-[14px] font-semibold text-ink">
                        {t(`starters.items.${starter.id}.title`)}
                      </h3>
                      <p className="mt-1.5 text-[12px] leading-relaxed text-ink-2">
                        {t(`starters.items.${starter.id}.desc`)}
                      </p>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2 pt-2">
                      <Button size="sm" onClick={() => use(built)}>
                        {t("starters.open")}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={env === null || quickRun.isPending}
                        onClick={() => quickRun.mutate(built)}
                      >
                        {t("starters.runNow")}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
            {quickRun.error && (
              <div className="mt-3">
                <ErrorBanner message={errorText(quickRun.error)} />
              </div>
            )}
          </Panel>

          <div className="flex justify-center">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setManualOpen((v) => !v)}
            >
              {manualOpen
                ? t("starters.hideManual")
                : t("starters.manualToggle")}
            </Button>
          </div>

          {manualOpen && (
            <div className="grid gap-6 xl:grid-cols-2">
              <Panel title={t("title")} subtitle={t("intro")}>
                <div className="space-y-4">
                  <div>
                    <div className="mb-1.5 text-[12px] font-medium text-ink-2">
                      {t("q1")}
                    </div>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {GOALS.map((g) => (
                        <button
                          key={g}
                          type="button"
                          aria-pressed={answers.goal === g}
                          onClick={() => setAnswers({ ...answers, goal: g })}
                          className={cn(
                            "rounded-xl border px-3 py-2 text-left text-[12px] font-medium transition-colors",
                            answers.goal === g
                              ? "border-[var(--trail-b)] bg-surface-3 text-ink"
                              : "border-hairline bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink"
                          )}
                        >
                          {t(`goals.${g}`)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={t("q2")}>
                      <Select
                        value={answers.dataMode}
                        onChange={(e) =>
                          setAnswers({
                            ...answers,
                            dataMode: e.target.value as CompassDataMode,
                          })
                        }
                      >
                        {DATA_MODES.map((m) => (
                          <option key={m} value={m}>
                            {t(`dataModes.${m}`)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={t("q3")}>
                      <Select
                        value={answers.design}
                        onChange={(e) =>
                          setAnswers({
                            ...answers,
                            design: e.target.value as CompassDesign,
                          })
                        }
                      >
                        {DESIGNS.map((d) => (
                          <option key={d} value={d}>
                            {t(`designs.${d}`)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t("conditionA")}>
                      <Select
                        value={answers.conditionA}
                        onChange={(e) =>
                          setAnswers({ ...answers, conditionA: e.target.value })
                        }
                      >
                        <option value="">{t("conditionDefault")}</option>
                        {blockKinds.map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={t("conditionB")}>
                      <Select
                        value={answers.conditionB}
                        onChange={(e) =>
                          setAnswers({ ...answers, conditionB: e.target.value })
                        }
                      >
                        <option value="">{t("conditionDefault")}</option>
                        {blockKinds.map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                </div>

                <div className="mt-5 rounded-xl border border-hairline bg-surface p-4">
                  <div className="text-sm font-semibold">
                    {recommendation.experiment.title}
                  </div>
                  <ol className="mt-3 space-y-1.5 text-[13px]">
                    {recommendation.experiment.steps.map((step) => (
                      <li key={step.id} className="flex items-baseline gap-2">
                        <span className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[11px] text-ink-2">
                          {step.id}
                        </span>
                        <span className="font-medium text-ink">
                          {tc(`stepNames.${step.kind}`)}
                        </span>
                        <span className="text-[12px] text-ink-2">
                          — {tc(`kinds.${step.kind}`)}
                        </span>
                      </li>
                    ))}
                  </ol>
                  {recommendation.caveats.length > 0 && (
                    <>
                      <div className="mt-3 text-[12px] font-semibold text-amber-400">
                        {t("caveats")}
                      </div>
                      <ul className="mt-1 list-disc space-y-1 pl-5 text-[12px] text-ink-2">
                        {recommendation.caveats.map((c) => (
                          <li key={c}>{c}</li>
                        ))}
                      </ul>
                    </>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => use(recommendation.experiment)}
                    >
                      {t("useOnCanvas")}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={env === null || quickRun.isPending}
                      onClick={() => quickRun.mutate(recommendation.experiment)}
                    >
                      {t("starters.runNow")}
                    </Button>
                  </div>
                </div>
              </Panel>

              <div className="space-y-6">
                <Panel
                  title={t("architect.title")}
                  action={
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSettingsOpen(true)}
                    >
                      {t("architect.ownModel")}
                    </Button>
                  }
                >
                  <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-ink-3">
                      {t("architect.examplesLabel")}
                    </span>
                    {(["e1", "e2", "e3"] as const).map((ex) => {
                      const text = t(`architect.examples.${ex}`);
                      return (
                        <button
                          key={ex}
                          type="button"
                          onClick={() => setPrompt(text)}
                          className="rounded-full border border-hairline bg-surface px-2.5 py-0.5 text-left text-[11px] text-ink-2 transition-colors hover:border-hairline-strong hover:text-ink"
                        >
                          {text.length > 48 ? `${text.slice(0, 47)}…` : text}
                        </button>
                      );
                    })}
                  </div>
                  <Textarea
                    rows={3}
                    value={prompt}
                    placeholder={t("architect.placeholder")}
                    onChange={(e) => setPrompt(e.target.value)}
                  />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      disabled={!prompt.trim() || architect.isPending}
                      onClick={() =>
                        architect.mutate({
                          prompt,
                          block_kinds: blockKinds,
                          block_labels: blockLabels,
                        })
                      }
                    >
                      {architect.isPending && <Spinner />}
                      {t("architect.instant")}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!prompt.trim() || direct.isPending}
                      onClick={() => direct.mutate()}
                    >
                      {direct.isPending && <Spinner />}
                      {t("architect.askOwn", { model: settings.model })}
                    </Button>
                  </div>
                  {architect.error && (
                    <div className="mt-3">
                      <ErrorBanner message={errorText(architect.error)} />
                    </div>
                  )}
                  {direct.error && (
                    <div className="mt-3">
                      <ErrorBanner message={errorText(direct.error)} />
                    </div>
                  )}

                  <div className="mt-5 border-t border-hairline pt-4">
                    <div className="text-[13px] font-semibold">
                      {t("architect.subscriptionTitle")}
                    </div>
                    <p className="mt-1 text-[12px] text-ink-2">
                      {t("architect.subscriptionIntro")}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <CopyButton
                        text={subscriptionPrompt}
                        label={t("architect.copyPrompt")}
                      />
                      {SUBSCRIPTION_WEB_TARGETS.map((target) => (
                        <a
                          key={target.id}
                          href={target.url}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex h-8 items-center rounded-full border border-hairline-strong bg-surface px-3.5 text-[12px] font-medium hover:bg-surface-2"
                        >
                          {target.name}
                        </a>
                      ))}
                    </div>
                    <Textarea
                      className="mt-3 font-mono text-[12px]"
                      rows={3}
                      value={pasted}
                      placeholder={t("architect.pastePlaceholder")}
                      onChange={(e) => setPasted(e.target.value)}
                    />
                    <Button
                      className="mt-2"
                      variant="secondary"
                      size="sm"
                      disabled={!pasted.trim()}
                      onClick={() => {
                        try {
                          setProposal(parseArchitectResponseJson(pasted));
                          setLocalError(null);
                        } catch (e) {
                          setLocalError((e as Error).message);
                        }
                      }}
                    >
                      {t("architect.readPasted")}
                    </Button>
                    {localError && (
                      <div className="mt-2">
                        <ErrorBanner message={localError} />
                      </div>
                    )}
                  </div>

                  {proposal && (
                    <ProposalView
                      proposal={proposal}
                      onUse={() => use(proposal.config)}
                    />
                  )}
                </Panel>

                <Panel title={t("blueprints.title")}>
                  {catalog.isPending && env !== null && <Spinner />}
                  {catalog.error && (
                    <ErrorBanner message={errorText(catalog.error)} />
                  )}
                  <ul className="space-y-2.5">
                    {(
                      (catalog.data?.blueprints ?? []) as {
                        id: string;
                        title: string;
                        description: string;
                        config: LabGraphExperiment;
                      }[]
                    ).map((bp) => (
                      <li
                        key={bp.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-hairline bg-surface p-3.5 transition-colors hover:border-hairline-strong"
                      >
                        <div>
                          <div className="text-sm font-medium">{bp.title}</div>
                          <p className="mt-0.5 text-[12px] text-ink-2">
                            {bp.description}
                          </p>
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => use(bp.config)}
                        >
                          {t("blueprints.use")}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </Panel>
              </div>
            </div>
          )}
        </>
      )}

      {settingsOpen && (
        <LlmSettingsModal
          settings={settings}
          onSave={(next) => {
            setSettings(next);
            saveLlmSettings(window.localStorage, next);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {datasetModalMode && (
        <DatasetModal
          initialMode={datasetModalMode}
          onClose={() => setDatasetModalMode(null)}
        />
      )}
    </div>
  );
}
