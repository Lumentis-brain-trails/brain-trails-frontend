"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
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
} from "@/components/ui";
import { useErrorText } from "@console/components/useErrorText";
import type {
  ArchitectIn,
  ArchitectOut,
  CatalogOut,
  LabGraphExperiment,
} from "./lib/types";
import {
  buildArchitectSubscriptionPrompt,
  buildCompassPipeline,
  callDirectLlm,
  loadLlmSettings,
  parseArchitectResponseJson,
  saveLlmSettings,
  SUBSCRIPTION_WEB_TARGETS,
  type CompassAnswers,
  type CompassDataMode,
  type CompassDesign,
  type CompassGoal,
  type LlmProvider,
  type LocalLlmSettings,
} from "./lib/compass";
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

/** Shows a proposed pipeline's steps and reasons with a button that loads it onto the canvas. */
function ProposalView({
  proposal,
  onUse,
}: {
  proposal: Proposal;
  onUse: () => void;
}) {
  const t = useTranslations("console.pipelineLab.studio.compass");
  return (
    <div className="mt-4 space-y-3 rounded-xl border border-sky-400/20 bg-sky-400/5 p-4">
      <div className="text-sm font-semibold">{proposal.config.title}</div>
      <ol className="space-y-1 text-[13px] text-slate-300">
        {proposal.config.steps.map((s) => (
          <li key={s.id}>
            <span className="font-mono text-sky-300">{s.id}</span> · {s.kind}
            {proposal.rationale.find((r) => r.step_id === s.id)?.why && (
              <span className="text-slate-400">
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
      <p className="mb-4 text-[13px] text-slate-400">{t("privacy")}</p>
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
 * Tab 1: three ways to a first pipeline — the deterministic Pipeline Compass, the AI
 * Pipeline Architect (server, own key / local model, or a personal chat subscription with
 * paste-back), and the official blueprints of `/lab/catalog`.
 */
export function CompassTab() {
  const t = useTranslations("console.pipelineLab.studio.compass");
  const errorText = useErrorText();
  const { client, env, options, setExperiment, setTab } = useStudio();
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

  const blockKinds = (options?.block_kinds ?? []).map((o) => o.value);
  const blockLabels = (options?.block_labels ?? []).map((o) => o.value);

  const catalog = useQuery({
    queryKey: ["studio-catalog", env],
    queryFn: () => client.get<CatalogOut>("lab/catalog"),
    enabled: env !== null,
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
    setExperiment(config);
    setTab("canvas");
  }

  const subscriptionPrompt = buildArchitectSubscriptionPrompt(
    prompt || t("architect.placeholder"),
    schemaHint,
    blockKinds
  );

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Panel title={t("title")}>
        <p className="mb-4 text-[13px] text-slate-400">{t("intro")}</p>
        <div className="space-y-4">
          <Field label={t("q1")}>
            <Select
              value={answers.goal}
              onChange={(e) =>
                setAnswers({ ...answers, goal: e.target.value as CompassGoal })
              }
            >
              {GOALS.map((g) => (
                <option key={g} value={g}>
                  {t(`goals.${g}`)}
                </option>
              ))}
            </Select>
          </Field>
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
        <div className="mt-5 rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="text-sm font-semibold">
            {recommendation.experiment.title}
          </div>
          <p className="mt-1 text-[13px] text-slate-300">
            {recommendation.summary}
          </p>
          <ol className="mt-3 space-y-1.5 text-[13px]">
            {recommendation.whySteps.map((w) => (
              <li key={w.stepId}>
                <span className="font-medium text-sky-300">{w.title}</span>
                <span className="text-slate-400">
                  {" — "}
                  {w.reason}
                </span>
              </li>
            ))}
          </ol>
          {recommendation.caveats.length > 0 && (
            <>
              <div className="mt-3 text-[12px] font-semibold text-amber-300">
                {t("caveats")}
              </div>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-[12px] text-amber-100/80">
                {recommendation.caveats.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </>
          )}
          <Button
            className="mt-4"
            size="sm"
            onClick={() => use(recommendation.experiment)}
          >
            {t("useOnCanvas")}
          </Button>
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
          <Textarea
            rows={4}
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

          <div className="mt-5 border-t border-white/10 pt-4">
            <div className="text-[13px] font-semibold">
              {t("architect.subscriptionTitle")}
            </div>
            <p className="mt-1 text-[12px] text-slate-400">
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
                  className="inline-flex h-8 items-center rounded-full border border-white/15 px-3.5 text-[13px] hover:bg-white/5"
                >
                  {target.name}
                </a>
              ))}
            </div>
            <Textarea
              className="mt-3 font-mono text-[12px]"
              rows={4}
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
                  setLocalError(errorText(e));
                }
              }}
            >
              {t("architect.readPasted")}
            </Button>
            {localError && (
              <div className="mt-3">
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
          {catalog.error && <ErrorBanner message={errorText(catalog.error)} />}
          <ul className="space-y-3">
            {(catalog.data?.blueprints ?? []).map((raw) => {
              const b = raw as {
                id: string;
                title: string;
                category: string;
                difficulty: string;
                description: string;
                config: LabGraphExperiment;
              };
              return (
                <li
                  key={b.id}
                  className="rounded-xl border border-white/10 p-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium">{b.title}</div>
                      <div className="mt-0.5 text-[12px] text-slate-400">
                        {b.category} · {b.difficulty}
                      </div>
                      <p className="mt-1.5 text-[13px] text-slate-300">
                        {b.description}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => use(b.config)}
                    >
                      {t("blueprints.use")}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
      {settingsOpen && (
        <LlmSettingsModal
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onSave={(s) => {
            saveLlmSettings(window.localStorage, s);
            setSettings(s);
          }}
        />
      )}
    </div>
  );
}
