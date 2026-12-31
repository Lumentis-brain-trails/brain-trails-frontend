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
import { useToast } from "@/components/Toast";
import { useErrorText } from "@console/components/useErrorText";
import type {
  CatalogOut,
  DatasetOut,
  LabSample,
  TemplateCreateIn,
  TemplateOut,
} from "./lib/types";
import {
  ALL_STEP_KINDS,
  CATEGORIES,
  CLEANING_PRESET_IDS,
  FOUNDATION_MODELS,
  PORT_COLORS,
  STEP_META,
  addFoundationModelToDag,
  addStepToDag,
  applyCleaningPreset,
  compatibleSources,
  connectStepsInDag,
  countVariants,
  describeStepIo,
  disconnectStepsInDag,
  dropSource,
  duplicateStepInDag,
  foundationModelAdvisory,
  inputsOf,
  layoutDag,
  paramSpec,
  parseSweepInput,
  recommendedNextKinds,
  removeStepFromDag,
  splitStepParams,
  updateStepInDag,
  validateDag,
  type CleaningPresetId,
  type DagOrientation,
  type Step,
  type StepCategory,
  type StepKind,
} from "./lib/dag";
import { ParamInput } from "./ParamInput";
import {
  CATEGORY_TINT,
  PipelineCanvas,
  STEP_DRAG_TYPE,
  type CanvasActiveSample,
} from "./PipelineCanvas";
import { graphResultOf, parseTags, runIsActive } from "./lib/studio";
import { Modal, Panel } from "./shared";
import { useStudio } from "./StudioContext";

/**
 * Whether a palette lane starts open: lanes holding a recommended next step, or Clean
 * on an empty pipeline.
 */
export function laneOpenByDefault(
  lane: StepCategory,
  hasRecommended: boolean,
  stepCount: number
): boolean {
  return hasRecommended || (stepCount === 0 && lane === "clean");
}

interface MethodGuide {
  id: string;
  title: string;
  tagline: string;
  summary: string;
  when_to_use: string;
  how_to_use: string;
  pros: string[];
  cons: string[];
  citation_key: string;
}

const SAMPLE_PALETTE = [
  "#38bdf8",
  "#34d399",
  "#f472b6",
  "#fbbf24",
  "#a78bfa",
  "#fb7185",
  "#2dd4bf",
  "#60a5fa",
  "#f97316",
  "#818cf8",
  "#4ade80",
  "#e879f9",
];

const RESERVED = new Set(["id", "kind", "input", "sweep"]);
type InspectorSection = "essentials" | "advanced" | "guide";

/** Save the current pipeline as a private, shared or public template. */
function SaveTemplateModal({ onClose }: { onClose: () => void }) {
  const t = useTranslations("console.pipelineLab.studio.canvas.save");
  const errorText = useErrorText();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { client, experiment } = useStudio();
  const [title, setTitle] = useState(experiment.title ?? "");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [visibility, setVisibility] = useState<"private" | "shared" | "public">(
    "private"
  );
  const [shareEmail, setShareEmail] = useState("");
  const [permission, setPermission] = useState<"view" | "edit">("view");

  const save = useMutation({
    mutationFn: async () => {
      const created = await client.post<TemplateOut>("lab/templates", {
        title,
        description,
        tags: parseTags(tags),
        visibility,
        config: experiment,
      } satisfies TemplateCreateIn);
      if (visibility === "shared" && shareEmail.trim()) {
        await client.post(`lab/templates/${created.id}/share`, {
          email: shareEmail.trim(),
          permission,
        });
      }
      return created;
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ["studio-templates"] });
      toast("success", t("saved", { title: created.title }));
      onClose();
    },
  });

  return (
    <Modal title={t("title")} onClose={onClose}>
      <div className="space-y-3">
        <Field label={t("name")}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={t("description")}>
          <Textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <Field label={t("tags")} hint={t("tagsHint")}>
          <Input value={tags} onChange={(e) => setTags(e.target.value)} />
        </Field>
        <Field label={t("visibility")}>
          <Select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as typeof visibility)}
          >
            <option value="private">{t("private")}</option>
            <option value="shared">{t("shared")}</option>
            <option value="public">{t("public")}</option>
          </Select>
        </Field>
        {visibility === "shared" && (
          <div className="grid grid-cols-[1fr_8rem] gap-3">
            <Field label={t("shareWith")}>
              <Input
                type="email"
                value={shareEmail}
                onChange={(e) => setShareEmail(e.target.value)}
              />
            </Field>
            <Field label={t("permission")}>
              <Select
                value={permission}
                onChange={(e) =>
                  setPermission(e.target.value as "view" | "edit")
                }
              >
                <option value="view">{t("view")}</option>
                <option value="edit">{t("edit")}</option>
              </Select>
            </Field>
          </div>
        )}
        {save.error && <ErrorBanner message={errorText(save.error)} />}
        <Button
          disabled={!title.trim() || save.isPending}
          onClick={() => save.mutate()}
        >
          {save.isPending && <Spinner />}
          {t("submit")}
        </Button>
      </div>
    </Modal>
  );
}

/**
 * Tab 3: Responsive 3-column Pipeline IDE:
 * - Left: Collapsible Lane Palette with Official Cleaning Presets & Brain Foundation Model cards
 * - Center: Inline Study Question & Unit Bar, Zoom/Preset Toolbar, and interactive SVG Canvas
 *   with visible Data Source root (`__data__`)
 * - Right: 3-tier Inspector (`Essentials`, `Advanced`, `Beginner's Guide`) + 1-click next steps
 */
export function DagCanvasTab() {
  const t = useTranslations("console.pipelineLab.studio.canvas");
  const { client, env, options, experiment, setExperiment, setTab, run } =
    useStudio();
  const steps = experiment.steps;
  const [selectedId, setSelectedId] = useState<string | null>(
    steps[0]?.id ?? null
  );
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] =
    useState<InspectorSection>("essentials");
  const [laneToggles, setLaneToggles] = useState<
    Partial<Record<StepCategory, boolean>>
  >({});
  const [saveOpen, setSaveOpen] = useState(false);
  const [sweepParam, setSweepParam] = useState("");
  const [sweepRaw, setSweepRaw] = useState("");
  const [draggingKind, setDraggingKind] = useState<StepKind | null>(null);
  const [zoom, setZoom] = useState(1);
  const [orientation, setOrientation] = useState<DagOrientation>("vertical");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);
  const [shownSampleCount, setShownSampleCount] = useState(3);
  const [simulateSample, setSimulateSample] = useState(false);
  const [paletteMode, setPaletteMode] = useState<"tailored" | "all">(
    steps.length > 0 ? "tailored" : "all"
  );
  const [editingDesign, setEditingDesign] = useState(false);

  const layout = useMemo(
    () => layoutDag(steps, { withSource: true, orientation, expandedIds }),
    [steps, orientation, expandedIds]
  );

  const datasets = useQuery({
    queryKey: ["studio-datasets", env],
    queryFn: () => client.get<DatasetOut[]>("lab/datasets"),
    enabled: env !== null,
  });
  const datasetsList = Array.isArray(datasets.data) ? datasets.data : [];
  const activeDataset =
    datasetsList.find((d) => d.id === experiment.dataset_id) ?? null;

  const runResult = graphResultOf(run);
  const realSamples: LabSample[] =
    (runResult?.variants?.[0]?.samples as LabSample[] | undefined) ?? [];

  const simulatedSample: CanvasActiveSample = {
    id: "W-SIM01",
    colorHex: "#38bdf8",
    person: "p01",
    label: experiment.question?.a ?? "baseline",
    steps: Object.fromEntries(
      steps.map((s) => [s.id, { payload: describeStepIo(s).outputPayload }])
    ),
  };

  const pickedReal =
    realSamples.find((s) => s.id === activeSampleId) ?? realSamples[0] ?? null;
  const activeCanvasSample: CanvasActiveSample | null = pickedReal
    ? {
        id: pickedReal.id,
        colorHex:
          SAMPLE_PALETTE[pickedReal.colour % SAMPLE_PALETTE.length] ??
          "#38bdf8",
        person: pickedReal.person,
        label: pickedReal.label,
        steps: pickedReal.steps as Record<string, Record<string, unknown>>,
      }
    : simulateSample
      ? simulatedSample
      : null;

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allExpanded =
    steps.length > 0 && steps.every((s) => expandedIds.has(s.id));
  function toggleExpandAll() {
    if (allExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(steps.map((s) => s.id)));
    }
  }
  const selected = steps.find((s) => s.id === selectedId) ?? steps[0] ?? null;
  const issues = validateDag(steps, experiment.question?.kind ?? "explore");
  const variants = countVariants(steps);
  const recommended = new Set(selected ? recommendedNextKinds(selected) : []);
  const nextKinds = selected ? recommendedNextKinds(selected) : [];
  const advisory = selected ? foundationModelAdvisory(steps, selected) : null;

  const tailoredCategories = useMemo(() => {
    if (steps.length === 0) return new Set<StepCategory>(CATEGORIES);
    const consumed = new Set<string>();
    for (const s of steps) {
      for (const src of inputsOf(s)) consumed.add(src);
    }
    const active = new Set<StepCategory>();
    for (const s of steps) {
      active.add(STEP_META[s.kind].category);
      if (!consumed.has(s.id)) {
        for (const nk of recommendedNextKinds(s)) {
          active.add(STEP_META[nk].category);
        }
      }
    }
    return active;
  }, [steps]);

  const showFoundationModels =
    paletteMode === "all" ||
    steps.some((s) => s.kind === "encode") ||
    recommended.has("encode");

  const catalog = useQuery({
    queryKey: ["studio-catalog", env],
    queryFn: () => client.get<CatalogOut>("lab/catalog"),
    enabled: env !== null && inspectorTab === "guide",
  });
  const guide = selected
    ? ((catalog.data?.methods ?? []) as unknown as MethodGuide[]).find(
        (m) => m.id === selected.kind
      )
    : undefined;

  const setSteps = (next: Step[]) =>
    setExperiment({ ...experiment, steps: next });

  function selectNode(id: string | null) {
    setSelectedId(id);
    if (id !== null) setInspectorOpen(true);
  }

  function add(kind: StepKind, onNodeId?: string) {
    const added = addStepToDag(
      steps,
      kind,
      dropSource(steps, kind, onNodeId, selected?.id ?? null)
    );
    setSteps(added.steps);
    selectNode(added.step.id);
    setInspectorTab("essentials");
  }

  const rawParams = selected
    ? Object.entries(selected).filter(([k]) => !RESERVED.has(k))
    : [];
  const { essentials, advanced } = selected
    ? splitStepParams(selected.kind, rawParams)
    : { essentials: [], advanced: [] };

  const sources = selected
    ? compatibleSources(steps, selected.kind, selected.id)
    : [];
  const wired = selected ? new Set(inputsOf(selected)) : new Set<string>();

  // Question & label choices for the inline Canvas Question Bar
  const q = experiment.question ?? {
    kind: "ab" as const,
    label: "block_kind" as const,
    a: "baseline",
    b: "gonogo",
    min_days: 1,
    max_days: 14,
  };
  const labelSource = q.label ?? "block_kind";
  const labelChoices = useMemo(() => {
    const list =
      labelSource === "block_label"
        ? options?.block_labels
        : labelSource === "trial"
          ? options?.trial_labels
          : options?.block_kinds;
    const vals = (list ?? []).map((o) => o.value).filter(Boolean);
    const extras = [q.a, q.b].filter((x): x is string => Boolean(x));
    return [...new Set([...extras, ...vals])];
  }, [labelSource, options, q.a, q.b]);

  const dataLabel = activeDataset
    ? activeDataset.name
    : experiment.dataset_id
      ? t("dataNode.dataset")
      : t("dataNode.archive", { env: env ?? "—" });
  const dataSub = activeDataset
    ? `${activeDataset.n_people}p · ${activeDataset.n_rows} rows`
    : !experiment.dataset_id && options
      ? t("dataNode.records", { n: options.research_recordings })
      : undefined;

  const showInspector = inspectorOpen && selected !== null;
  const gridCols =
    paletteOpen && showInspector
      ? "lg:grid-cols-[15.5rem_minmax(0,1fr)_21.5rem]"
      : paletteOpen
        ? "lg:grid-cols-[15.5rem_minmax(0,1fr)]"
        : showInspector
          ? "lg:grid-cols-[minmax(0,1fr)_21.5rem]"
          : "lg:grid-cols-1";

  return (
    <div className={cn("grid items-start gap-4", gridCols)}>
      {/* LEFT PANE: Collapsible Tailored Lane Palette + Brain Foundation Models */}
      {paletteOpen && (
        <Panel
          title={t("palette")}
          className="p-4"
          action={
            <div className="flex items-center gap-1">
              <div className="inline-flex rounded-full border border-hairline bg-surface p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPaletteMode("tailored")}
                  className={cn(
                    "rounded-full px-2.5 py-0.5 font-medium transition-colors",
                    paletteMode === "tailored"
                      ? "bg-surface-3 text-ink"
                      : "text-ink-3 hover:text-ink-2"
                  )}
                >
                  {t("paletteTailored")}
                </button>
                <button
                  type="button"
                  onClick={() => setPaletteMode("all")}
                  className={cn(
                    "rounded-full px-2.5 py-0.5 font-medium transition-colors",
                    paletteMode === "all"
                      ? "bg-surface-3 text-ink"
                      : "text-ink-3 hover:text-ink-2"
                  )}
                >
                  {t("paletteAll")}
                </button>
              </div>
              <button
                type="button"
                aria-label={t("toolbar.hidePalette")}
                title={t("toolbar.hidePalette")}
                onClick={() => setPaletteOpen(false)}
                className="rounded-full px-1.5 py-0.5 text-[13px] text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
              >
                ×
              </button>
            </div>
          }
        >
          <p className="mb-3 text-[11.5px] leading-snug text-ink-2">
            {t("paletteHint")}
          </p>
          {CATEGORIES.filter(
            (cat) => paletteMode === "all" || tailoredCategories.has(cat)
          ).map((cat) => {
            const kinds = ALL_STEP_KINDS.filter(
              (k) => STEP_META[k].category === cat
            );
            const hasRecommended = kinds.some((k) => recommended.has(k));
            const open =
              laneToggles[cat] ??
              laneOpenByDefault(cat, hasRecommended, steps.length);
            return (
              <section
                key={cat}
                className="mb-1.5 border-b border-hairline pb-1.5"
              >
                <button
                  type="button"
                  aria-expanded={open}
                  data-testid={`lane-${cat}`}
                  onClick={() =>
                    setLaneToggles((prev) => ({ ...prev, [cat]: !open }))
                  }
                  className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-surface-2"
                >
                  <span
                    aria-hidden
                    className={cn(
                      "text-[10px] text-ink-3 transition-transform",
                      open && "rotate-90"
                    )}
                  >
                    ▶
                  </span>
                  <span
                    className="flex-1 text-[11px] font-bold tracking-wider uppercase"
                    style={{ color: CATEGORY_TINT[cat] }}
                  >
                    {t(`categories.${cat}`)}
                  </span>
                  {hasRecommended && !open && (
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-[var(--trail-b)]"
                      title={t("recommended")}
                    />
                  )}
                  <span className="text-[11px] tabular-nums text-ink-3">
                    {kinds.length}
                  </span>
                </button>

                {open && (
                  <div className="space-y-1.5 pt-1.5 pb-1">
                    {kinds.map((k) => (
                      <button
                        key={k}
                        type="button"
                        draggable
                        data-testid={`palette-${k}`}
                        onDragStart={(e) => {
                          e.dataTransfer.setData(STEP_DRAG_TYPE, k);
                          e.dataTransfer.effectAllowed = "copy";
                          setDraggingKind(k);
                        }}
                        onDragEnd={() => setDraggingKind(null)}
                        onClick={() => add(k)}
                        className={cn(
                          "flex w-full cursor-grab items-start gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors active:cursor-grabbing",
                          recommended.has(k)
                            ? "border-[var(--trail-b)] bg-surface-3/80 text-ink shadow-xs"
                            : "border-hairline bg-surface text-ink hover:border-hairline-strong hover:bg-surface-2"
                        )}
                        title={
                          recommended.has(k) ? t("recommended") : undefined
                        }
                      >
                        <span
                          aria-hidden
                          className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                          style={{
                            background: PORT_COLORS[STEP_META[k].produces],
                          }}
                        />
                        <span className="min-w-0">
                          <span className="block text-[12.5px] font-semibold text-ink">
                            {t(`stepNames.${k}`)}
                          </span>
                          <span className="block text-[11px] leading-snug text-ink-2">
                            {t(`kinds.${k}`)}
                          </span>
                        </span>
                      </button>
                    ))}

                    {/* Visible Brain Foundation Models Sub-Group in Describe Lane */}
                    {cat === "describe" && showFoundationModels && (
                      <div className="mt-2 rounded-xl border border-hairline bg-surface/60 p-2">
                        <div className="mb-1.5 px-1 text-[10.5px] font-bold tracking-wider text-[var(--trail-b)] uppercase">
                          {t("foundation.groupTitle")}
                        </div>
                        <div className="space-y-1">
                          {FOUNDATION_MODELS.map((fm) => (
                            <button
                              key={fm.id}
                              type="button"
                              onClick={() => {
                                const res = addFoundationModelToDag(
                                  steps,
                                  fm.id,
                                  selected?.id
                                );
                                setSteps(res.steps);
                                setSelectedId(res.step.id);
                              }}
                              className="flex w-full items-center justify-between gap-1.5 rounded-lg border border-hairline bg-surface px-2 py-1.5 text-left transition-colors hover:border-hairline-strong hover:bg-surface-2"
                            >
                              <div className="min-w-0">
                                <div className="truncate text-[12px] font-semibold text-ink">
                                  {fm.name}
                                </div>
                                <div className="truncate text-[10px] text-ink-3">
                                  {fm.family}
                                </div>
                              </div>
                              <span className="shrink-0 rounded bg-surface-3 px-1.5 py-0.5 text-[9.5px] font-medium text-ink-2">
                                {fm.licence.split(" ")[0]}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </Panel>
      )}

      {/* CENTER PANE: Study Summary Bar + Toolbar + Interactive Neural Workbench */}
      <Panel
        title={t("title")}
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            {!paletteOpen && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPaletteOpen(true)}
              >
                {t("toolbar.showPalette")}
              </Button>
            )}
            <span className="mr-1 rounded-full bg-surface px-2.5 py-0.5 text-[11.5px] font-medium text-ink-2">
              {t("variants", { n: variants })}
            </span>
            <Select
              aria-label={t("toolbar.presets")}
              className="h-8 w-44 text-[12px]"
              value=""
              onChange={(e) => {
                const preset = e.target.value as CleaningPresetId;
                if (!preset) return;
                const applied = applyCleaningPreset(steps, preset);
                setSteps(applied.steps);
                selectNode(applied.stepId);
              }}
            >
              <option value="">{t("toolbar.presets")}</option>
              {CLEANING_PRESET_IDS.map((pid) => (
                <option key={pid} value={pid}>
                  {t(`presets.${pid}`)}
                </option>
              ))}
            </Select>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSaveOpen(true)}
            >
              {t("saveTemplate")}
            </Button>
            {!showInspector && selected && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setInspectorOpen(true)}
              >
                {t("toolbar.showInspector")}
              </Button>
            )}
          </div>
        }
      >
        {/* Tailored Study Summary Pill (expands inline Question Bar only when editing) */}
        <div className="rounded-xl border border-hairline bg-surface px-3 py-2 text-[12px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-ink-2">
              <span
                aria-hidden
                className="h-2 w-2 rounded-full bg-[var(--trail-b)]"
              />
              <span className="font-medium text-ink">
                {q.kind === "ab"
                  ? t("questionBar.summaryAb", {
                      a: q.a || "A",
                      b: q.b || "B",
                      source: t(`questionBar.sources.${labelSource}`),
                      unit:
                        experiment.unit === "person_label"
                          ? t("questionBar.unitPerson")
                          : t("questionBar.unitBlock"),
                    })
                  : t("questionBar.summaryExplore", {
                      source: t(`questionBar.sources.${labelSource}`),
                      unit:
                        experiment.unit === "person_label"
                          ? t("questionBar.unitPerson")
                          : t("questionBar.unitBlock"),
                    })}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setEditingDesign((v) => !v)}
              className="rounded-full border border-hairline bg-surface-2 px-2.5 py-0.5 text-[11.5px] font-medium text-ink-2 transition-colors hover:border-hairline-strong hover:text-ink"
            >
              {editingDesign ? t("questionBar.done") : t("questionBar.edit")}
            </button>
          </div>

          {editingDesign && (
            <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-hairline pt-2.5">
              <label className="flex items-center gap-1.5">
                <span className="font-medium text-ink-2">
                  {t("questionBar.mode")}
                </span>
                <Select
                  className="h-7 w-36 text-[12px]"
                  value={q.kind === "ab" ? "ab" : "explore"}
                  onChange={(e) => {
                    const mode = e.target.value as "ab" | "explore";
                    setExperiment({
                      ...experiment,
                      question:
                        mode === "ab"
                          ? {
                              ...q,
                              kind: "ab",
                              label: labelSource,
                              a: q.a || labelChoices[0] || "baseline",
                              b: q.b || labelChoices[1] || "gonogo",
                            }
                          : { ...q, kind: "explore", label: labelSource },
                    });
                  }}
                >
                  <option value="ab">{t("questionBar.ab")}</option>
                  <option value="explore">{t("questionBar.explore")}</option>
                </Select>
              </label>

              <label className="flex items-center gap-1.5">
                <span className="text-ink-3">{t("questionBar.labelBy")}</span>
                <Select
                  className="h-7 w-32 text-[12px]"
                  value={labelSource}
                  onChange={(e) =>
                    setExperiment({
                      ...experiment,
                      question: {
                        ...q,
                        label: e.target.value as typeof labelSource,
                      },
                    })
                  }
                >
                  <option value="block_kind">
                    {t("questionBar.sources.block_kind")}
                  </option>
                  <option value="block_label">
                    {t("questionBar.sources.block_label")}
                  </option>
                  <option value="trial">
                    {t("questionBar.sources.trial")}
                  </option>
                </Select>
              </label>

              {q.kind === "ab" && (
                <>
                  <label className="flex items-center gap-1">
                    <span className="font-semibold text-[var(--trail-b)]">
                      {t("questionBar.condA")}
                    </span>
                    {labelChoices.length > 0 ? (
                      <Select
                        className="h-7 w-28 text-[12px]"
                        value={q.a ?? ""}
                        onChange={(e) =>
                          setExperiment({
                            ...experiment,
                            question: { ...q, a: e.target.value },
                          })
                        }
                      >
                        {labelChoices.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Input
                        className="h-7 w-24 text-[12px]"
                        value={q.a ?? ""}
                        onChange={(e) =>
                          setExperiment({
                            ...experiment,
                            question: { ...q, a: e.target.value },
                          })
                        }
                      />
                    )}
                  </label>
                  <label className="flex items-center gap-1">
                    <span className="font-semibold text-[var(--trail-d)]">
                      {t("questionBar.condB")}
                    </span>
                    {labelChoices.length > 0 ? (
                      <Select
                        className="h-7 w-28 text-[12px]"
                        value={q.b ?? ""}
                        onChange={(e) =>
                          setExperiment({
                            ...experiment,
                            question: { ...q, b: e.target.value },
                          })
                        }
                      >
                        {labelChoices.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Input
                        className="h-7 w-24 text-[12px]"
                        value={q.b ?? ""}
                        onChange={(e) =>
                          setExperiment({
                            ...experiment,
                            question: { ...q, b: e.target.value },
                          })
                        }
                      />
                    )}
                  </label>
                </>
              )}

              <label className="ml-auto flex items-center gap-1.5">
                <span className="text-ink-3">{t("questionBar.unit")}</span>
                <Select
                  className="h-7 w-36 text-[12px]"
                  value={experiment.unit ?? "recording_block"}
                  onChange={(e) =>
                    setExperiment({
                      ...experiment,
                      unit: e.target.value as
                        "recording_block" | "person_label",
                    })
                  }
                >
                  <option value="recording_block">
                    {t("questionBar.unitBlock")}
                  </option>
                  <option value="person_label">
                    {t("questionBar.unitPerson")}
                  </option>
                </Select>
              </label>
            </div>
          )}
        </div>

        <PipelineCanvas
          steps={steps}
          layout={layout}
          orientation={orientation}
          onToggleOrientation={() =>
            setOrientation((o) =>
              o === "vertical" ? "horizontal" : "vertical"
            )
          }
          expandedIds={expandedIds}
          onToggleExpand={toggleExpand}
          onToggleExpandAll={toggleExpandAll}
          allExpanded={allExpanded}
          activeSample={activeCanvasSample}
          selectedId={selected?.id ?? null}
          draggingKind={draggingKind}
          zoom={zoom}
          onZoomChange={(next) =>
            setZoom(Math.max(0.5, Math.min(2.0, Number(next.toFixed(2)))))
          }
          onZoomOut={() =>
            setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))
          }
          onZoomIn={() =>
            setZoom((z) => Math.min(2.0, Number((z + 0.15).toFixed(2))))
          }
          onZoomReset={() => setZoom(1)}
          runActive={runIsActive(run)}
          nextKinds={nextKinds}
          onAddNext={(nk) => add(nk, selected?.id)}
          dataLabel={dataLabel}
          dataSub={dataSub}
          onSelectData={() => setTab("cohort")}
          onSelect={selectNode}
          onSteps={setSteps}
          onDropKind={(kind, onNodeId) => {
            add(kind, onNodeId);
            setDraggingKind(null);
          }}
        />

        {/* Random Cohort Sample Journey Tracer (live post-run samples + design-time flow simulator) */}
        <div className="mt-3 rounded-xl border border-hairline bg-surface/80 p-3 text-[12px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-ink">
                {t("sampleTrace.title")}
              </span>
              <span className="text-ink-3">
                {realSamples.length > 0
                  ? t("sampleTrace.liveSub", { n: realSamples.length })
                  : t("sampleTrace.designSub", {
                      n: experiment.trace?.pool ?? 8,
                    })}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {realSamples.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !simulateSample;
                    setSimulateSample(next);
                    if (next && !allExpanded) {
                      setExpandedIds(new Set(steps.map((s) => s.id)));
                    }
                  }}
                  className={cn(
                    "rounded-full border px-3 py-1 text-[11.5px] font-medium transition-colors",
                    simulateSample
                      ? "border-[var(--trail-b)] bg-[var(--trail-b)]/15 text-ink"
                      : "border-hairline bg-surface-2 text-ink-2 hover:text-ink"
                  )}
                >
                  {simulateSample
                    ? t("sampleTrace.stopPreview")
                    : t("sampleTrace.previewButton")}
                </button>
              )}
              <Select
                aria-label={t("sampleTrace.poolAria")}
                className="h-7 w-32 text-[11.5px]"
                value={String(experiment.trace?.pool ?? 8)}
                onChange={(e) =>
                  setExperiment({
                    ...experiment,
                    trace: {
                      pool: Number(e.target.value) || 8,
                      seed: experiment.trace?.seed ?? 0,
                      ids: experiment.trace?.ids ?? [],
                    },
                  })
                }
              >
                <option value="8">{t("sampleTrace.poolN", { n: 8 })}</option>
                <option value="16">{t("sampleTrace.poolN", { n: 16 })}</option>
                <option value="24">{t("sampleTrace.poolN", { n: 24 })}</option>
              </Select>
              <button
                type="button"
                onClick={() =>
                  setExperiment({
                    ...experiment,
                    trace: {
                      pool: experiment.trace?.pool ?? 8,
                      seed: ((experiment.trace?.seed ?? 0) + 137) % 100000,
                      ids: [],
                    },
                  })
                }
                className="rounded-full border border-hairline bg-surface-2 px-2.5 py-1 text-[11.5px] text-ink-2 hover:text-ink"
              >
                {t("sampleTrace.shuffleSeed")}
              </button>
            </div>
          </div>

          {realSamples.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {realSamples.slice(0, shownSampleCount).map((s) => {
                const col =
                  SAMPLE_PALETTE[s.colour % SAMPLE_PALETTE.length] ?? "#38bdf8";
                const isSel = pickedReal?.id === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setActiveSampleId(s.id);
                      if (!allExpanded) {
                        setExpandedIds(new Set(steps.map((st) => st.id)));
                      }
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11.5px] transition-all",
                      isSel
                        ? "border-ink/60 bg-surface-3 text-ink shadow-xs"
                        : "border-hairline bg-surface text-ink-2 hover:text-ink"
                    )}
                  >
                    <span
                      aria-hidden
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ background: col }}
                    />
                    <span>{`${s.id} · ${s.person.slice(0, 6)} · ${s.label ?? "—"}`}</span>
                  </button>
                );
              })}
              {shownSampleCount < realSamples.length && (
                <button
                  type="button"
                  onClick={() => setShownSampleCount((c) => c + 1)}
                  className="rounded-full border border-hairline bg-surface-2 px-2.5 py-1 text-[11.5px] text-ink-2 hover:text-ink"
                >
                  {t("sampleTrace.drawAnother")}
                </button>
              )}
            </div>
          )}
        </div>
        <p className="mt-2.5 text-[11.5px] text-ink-3">{t("canvasHint")}</p>

        {issues.length > 0 && (
          <ul className="mt-3 space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[12.5px] text-amber-200">
            {issues.map((i, idx) => (
              <li
                key={`${i.code}-${i.stepId ?? idx}`}
                className="flex items-center justify-between gap-2"
              >
                <span>{t(`issues.${i.code}`, { step: i.stepId ?? "—" })}</span>
                {i.stepId && (
                  <button
                    type="button"
                    onClick={() => setSelectedId(i.stepId ?? null)}
                    className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[11px] hover:bg-amber-500/30"
                  >
                    {i.stepId}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* RIGHT PANE: Collapsible 3-Tier Step Inspector (Essentials / Advanced / Beginner's Guide) */}
      {showInspector && selected && (
        <Panel
          className="p-4"
          title={t(`stepNames.${selected.kind}`)}
          subtitle={`${selected.id} · ${selected.kind}`}
          action={
            <div className="flex items-center gap-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const dup = duplicateStepInDag(steps, selected.id);
                  setSteps(dup.steps);
                  if (dup.step) selectNode(dup.step.id);
                }}
              >
                {t("toolbar.duplicate")}
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  const remaining = removeStepFromDag(steps, selected.id);
                  setSteps(remaining);
                  setSelectedId(remaining[0]?.id ?? null);
                }}
              >
                {t("remove")}
              </Button>
              <button
                type="button"
                aria-label={t("toolbar.hideInspector")}
                title={t("toolbar.hideInspector")}
                onClick={() => setInspectorOpen(false)}
                className="ml-0.5 rounded-full px-1.5 py-0.5 text-[13px] text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
              >
                ×
              </button>
            </div>
          }
        >
          {selected && (
            <div className="space-y-4">
              <p className="text-[12px] leading-relaxed text-ink-2">
                {t(`kinds.${selected.kind}`)}
              </p>

              {/* Foundation-model non-blocking advisory card */}
              {advisory && (
                <div
                  className={cn(
                    "space-y-2 rounded-xl border p-3 text-[12px]",
                    advisory.live && advisory.mismatches.length === 0
                      ? "border-emerald-500/30 bg-emerald-500/10"
                      : "border-amber-500/30 bg-amber-500/10"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "font-semibold",
                        advisory.live && advisory.mismatches.length === 0
                          ? "text-emerald-300"
                          : "text-amber-300"
                      )}
                    >
                      {advisory.model.name}
                    </span>
                    <span className="rounded bg-surface-3 px-1.5 py-0.5 text-[10.5px] text-ink-2">
                      {advisory.model.licence}
                    </span>
                  </div>
                  <p className="text-ink-2">
                    {advisory.live
                      ? t("foundation.liveNote")
                      : t("foundation.storedNote")}
                  </p>
                  {advisory.mismatches.map((m) => (
                    <p key={m} className="font-medium text-amber-200">
                      {t("foundation.mismatchNote", { detail: m })}
                    </p>
                  ))}
                  {advisory.model.id === "petrus" &&
                    advisory.mismatches.length > 0 && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const res = applyCleaningPreset(
                            steps,
                            "reve_published"
                          );
                          setSteps(res.steps);
                        }}
                      >
                        {t("foundation.applyReve")}
                      </Button>
                    )}
                </div>
              )}

              {/* 1-Click Recommended Next Steps */}
              {nextKinds.length > 0 && (
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-ink-3 uppercase">
                    {t("nextSteps")}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {nextKinds.map((nk) => (
                      <button
                        key={nk}
                        type="button"
                        onClick={() => add(nk, selected.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-hairline bg-surface px-2.5 py-1 text-[11.5px] font-medium text-ink transition-colors hover:border-[var(--trail-b)] hover:bg-surface-2"
                      >
                        <span
                          aria-hidden
                          className="h-1.5 w-1.5 rounded-full"
                          style={{
                            background: PORT_COLORS[STEP_META[nk].produces],
                          }}
                        />
                        {`+ ${t(`stepNames.${nk}`)}`}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 3-Tier Segmented Control: Essentials / Advanced / Guide */}
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface p-1 text-[12px]">
                <button
                  type="button"
                  onClick={() => setInspectorTab("essentials")}
                  className={cn(
                    "rounded-lg py-1.5 font-medium transition-colors",
                    inspectorTab === "essentials"
                      ? "bg-surface-3 text-ink shadow-xs"
                      : "text-ink-2 hover:text-ink"
                  )}
                >
                  {t("inspectorTabs.essentials")}
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab("advanced")}
                  className={cn(
                    "rounded-lg py-1.5 font-medium transition-colors",
                    inspectorTab === "advanced"
                      ? "bg-surface-3 text-ink shadow-xs"
                      : "text-ink-2 hover:text-ink"
                  )}
                >
                  {t("inspectorTabs.advanced", { n: advanced.length })}
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab("guide")}
                  className={cn(
                    "rounded-lg py-1.5 font-medium transition-colors",
                    inspectorTab === "guide"
                      ? "bg-surface-3 text-ink shadow-xs"
                      : "text-ink-2 hover:text-ink"
                  )}
                >
                  {t("inspectorTabs.guide")}
                </button>
              </div>

              {inspectorTab === "guide" && (
                <div className="space-y-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3.5 text-[12.5px]">
                  {catalog.isPending && <Spinner />}
                  {!catalog.isPending && !guide && (
                    <p className="text-ink-2">{t("guide.none")}</p>
                  )}
                  {guide && (
                    <>
                      <div className="text-sm font-semibold text-ink">
                        {guide.title}
                      </div>
                      <p className="text-ink-2">{guide.tagline}</p>
                      <div>
                        <span className="font-semibold text-emerald-400">
                          {t("guide.measures")}
                        </span>{" "}
                        {guide.summary}
                      </div>
                      <div>
                        <span className="font-semibold text-emerald-400">
                          {t("guide.when")}
                        </span>{" "}
                        {guide.when_to_use}
                      </div>
                      <div>
                        <span className="font-semibold text-emerald-400">
                          {t("guide.how")}
                        </span>{" "}
                        {guide.how_to_use}
                      </div>
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div>
                          <div className="font-semibold text-emerald-400">
                            {t("guide.pros")}
                          </div>
                          <ul className="mt-1 list-disc space-y-1 pl-4 text-[12px] text-ink">
                            {guide.pros.map((p) => (
                              <li key={p}>{p}</li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <div className="font-semibold text-rose-400">
                            {t("guide.cons")}
                          </div>
                          <ul className="mt-1 list-disc space-y-1 pl-4 text-[12px] text-ink">
                            {guide.cons.map((c) => (
                              <li key={c}>{c}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                      <div className="pt-1 font-mono text-[11.5px] text-ink-2">
                        {t("guide.citation", { key: guide.citation_key })}
                      </div>
                    </>
                  )}
                </div>
              )}

              {inspectorTab !== "guide" && (
                <>
                  {inspectorTab === "essentials" &&
                    STEP_META[selected.kind].accepts.length > 0 && (
                      <div>
                        <div className="mb-1.5 text-[12px] font-medium text-ink-2">
                          {t("inputs")}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {sources.length === 0 && (
                            <span className="text-[12px] text-ink-3">
                              {t("noSources")}
                            </span>
                          )}
                          {sources.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() =>
                                setSteps(
                                  wired.has(s.id)
                                    ? disconnectStepsInDag(
                                        steps,
                                        s.id,
                                        selected.id
                                      )
                                    : connectStepsInDag(
                                        steps,
                                        s.id,
                                        selected.id
                                      )
                                )
                              }
                              className={cn(
                                "rounded-lg border px-2.5 py-1 font-mono text-[12px] transition-colors",
                                wired.has(s.id)
                                  ? "border-[var(--trail-b)] bg-surface-3 text-ink"
                                  : "border-hairline bg-surface text-ink-2 hover:text-ink"
                              )}
                            >
                              {s.id}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                  <div
                    className="space-y-2.5"
                    key={`${selected.id}-${inspectorTab}`}
                  >
                    {(inspectorTab === "essentials"
                      ? essentials
                      : advanced
                    ).map(([name, value]) => (
                      <ParamInput
                        key={name}
                        name={name}
                        value={value}
                        spec={paramSpec(selected.kind, name)}
                        onChange={(v) =>
                          setSteps(
                            updateStepInDag(steps, selected.id, { [name]: v })
                          )
                        }
                      />
                    ))}
                  </div>

                  {STEP_META[selected.kind].sweepable.length > 0 && (
                    <div className="rounded-xl border border-hairline bg-surface p-3">
                      <div className="mb-2 text-[12.5px] font-semibold">
                        {t("sweep.title")}
                      </div>
                      {Object.entries(selected.sweep ?? {}).map(([p, vals]) => (
                        <div
                          key={p}
                          className="mb-1.5 flex items-center justify-between rounded-lg bg-surface-2 px-2 py-1 text-[11.5px]"
                        >
                          <span className="truncate font-mono">
                            {p}: {JSON.stringify(vals)}
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              const rest = { ...(selected.sweep ?? {}) };
                              delete rest[p];
                              setSteps(
                                updateStepInDag(steps, selected.id, {
                                  sweep: rest,
                                })
                              );
                            }}
                          >
                            {t("sweep.remove")}
                          </Button>
                        </div>
                      ))}
                      <div className="flex flex-col gap-2">
                        <Select
                          className="h-8 text-[12px]"
                          value={sweepParam}
                          onChange={(e) => setSweepParam(e.target.value)}
                        >
                          <option value="">{t("sweep.param")}</option>
                          {STEP_META[selected.kind].sweepable.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </Select>
                        <div className="flex gap-2">
                          <Input
                            className="h-8 text-[12px]"
                            placeholder={t("sweep.values")}
                            value={sweepRaw}
                            onChange={(e) => setSweepRaw(e.target.value)}
                          />
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={!sweepParam || !sweepRaw.trim()}
                            onClick={() => {
                              setSteps(
                                updateStepInDag(steps, selected.id, {
                                  sweep: {
                                    ...(selected.sweep ?? {}),
                                    [sweepParam]: parseSweepInput(
                                      sweepParam,
                                      sweepRaw,
                                      selected.kind
                                    ),
                                  },
                                })
                              );
                              setSweepRaw("");
                            }}
                          >
                            {t("sweep.add")}
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </Panel>
      )}

      {saveOpen && <SaveTemplateModal onClose={() => setSaveOpen(false)} />}
    </div>
  );
}
