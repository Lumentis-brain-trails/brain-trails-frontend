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
import type { CatalogOut, TemplateCreateIn, TemplateOut } from "./lib/types";
import {
  ALL_STEP_KINDS,
  STEP_META,
  connectStepsInDag,
  compatibleSources,
  countVariants,
  createStep,
  disconnectStepsInDag,
  inputsOf,
  layoutDag,
  parseSweepInput,
  recommendedNextKinds,
  removeStepFromDag,
  updateStepInDag,
  validateDag,
  type Step,
  type StepCategory,
  type StepKind,
} from "./lib/dag";
import { parseTags } from "./lib/studio";
import { Modal, Panel } from "./shared";
import { useStudio } from "./StudioContext";

const CATEGORIES: StepCategory[] = [
  "preprocessing",
  "encoding",
  "neuroscience",
  "topology",
  "statistics",
];

const CATEGORY_TINT: Record<StepCategory, string> = {
  preprocessing: "#38bdf8",
  encoding: "#a78bfa",
  neuroscience: "#34d399",
  topology: "#fbbf24",
  statistics: "#f472b6",
};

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

const RESERVED = new Set(["id", "kind", "input", "sweep"]);

/** Edits one parameter of a step: numbers, booleans and text inline, the rest as JSON. */
function ParamInput({
  name,
  value,
  onChange,
}: {
  name: string;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const [draft, setDraft] = useState(() => JSON.stringify(value));
  if (typeof value === "boolean") {
    return (
      <label className="flex items-center gap-2 text-[13px]">
        <input
          type="checkbox"
          checked={value}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="font-mono">{name}</span>
      </label>
    );
  }
  if (
    typeof value === "number" ||
    typeof value === "string" ||
    value === null
  ) {
    return (
      <Field label={name}>
        <Input
          className="h-8 font-mono text-[13px]"
          value={value === null ? "" : String(value)}
          onChange={(e) => {
            const raw = e.target.value;
            if (typeof value === "number")
              onChange(raw === "" ? null : Number(raw));
            else onChange(raw === "" && value === null ? null : raw);
          }}
        />
      </Field>
    );
  }
  return (
    <Field label={name}>
      <Textarea
        className="font-mono text-[12px]"
        rows={2}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          try {
            onChange(JSON.parse(draft));
          } catch {
            setDraft(JSON.stringify(value));
          }
        }}
      />
    </Field>
  );
}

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
 * Tab 3: the pipeline as a graph. Nodes are laid out topologically with typed, coloured
 * wires; the palette highlights what fits after the selected step; the inspector edits its
 * inputs, parameters and sweeps; the guide drawer explains the method from `/lab/catalog`.
 */
export function DagCanvasTab() {
  const t = useTranslations("console.pipelineLab.studio.canvas");
  const { client, env, experiment, setExperiment } = useStudio();
  const steps = experiment.steps;
  const [selectedId, setSelectedId] = useState<string | null>(
    steps[0]?.id ?? null
  );
  const [guideOpen, setGuideOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [sweepParam, setSweepParam] = useState("");
  const [sweepRaw, setSweepRaw] = useState("");

  const layout = useMemo(() => layoutDag(steps), [steps]);
  const selected = steps.find((s) => s.id === selectedId) ?? null;
  const issues = validateDag(steps, experiment.question?.kind ?? "explore");
  const variants = countVariants(steps);
  const recommended = new Set(selected ? recommendedNextKinds(selected) : []);

  const catalog = useQuery({
    queryKey: ["studio-catalog", env],
    queryFn: () => client.get<CatalogOut>("lab/catalog"),
    enabled: env !== null && guideOpen,
  });
  const guide = selected
    ? ((catalog.data?.methods ?? []) as unknown as MethodGuide[]).find(
        (m) => m.id === selected.kind
      )
    : undefined;

  const setSteps = (next: Step[]) =>
    setExperiment({ ...experiment, steps: next });

  function add(kind: StepKind) {
    const step = createStep(steps, kind, selected?.id);
    setSteps([...steps, step]);
    setSelectedId(step.id);
  }

  const params = selected
    ? Object.entries(selected).filter(([k]) => !RESERVED.has(k))
    : [];
  const sources = selected
    ? compatibleSources(steps, selected.kind, selected.id)
    : [];
  const wired = selected ? new Set(inputsOf(selected)) : new Set<string>();

  return (
    <div className="grid gap-6 2xl:grid-cols-[14rem_minmax(0,1fr)_22rem] xl:grid-cols-[14rem_minmax(0,1fr)]">
      <Panel title={t("palette")}>
        {CATEGORIES.map((cat) => (
          <div key={cat} className="mb-3">
            <div
              className="mb-1 text-[11px] font-semibold tracking-wider uppercase"
              style={{ color: CATEGORY_TINT[cat] }}
            >
              {t(`categories.${cat}`)}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ALL_STEP_KINDS.filter((k) => STEP_META[k].category === cat).map(
                (k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => add(k)}
                    className={cn(
                      "rounded-md border px-2 py-1 font-mono text-[12px]",
                      recommended.has(k)
                        ? "border-sky-400 bg-sky-400/15 text-sky-100"
                        : "border-white/10 text-slate-300 hover:bg-white/5"
                    )}
                    title={recommended.has(k) ? t("recommended") : undefined}
                  >
                    {k}
                  </button>
                )
              )}
            </div>
          </div>
        ))}
      </Panel>

      <Panel
        title={t("title")}
        action={
          <div className="flex gap-2">
            <span className="self-center text-[12px] text-slate-400">
              {t("variants", { n: variants })}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSaveOpen(true)}
            >
              {t("saveTemplate")}
            </Button>
          </div>
        }
      >
        <Field label={t("experimentTitle")}>
          <Input
            value={experiment.title ?? ""}
            onChange={(e) =>
              setExperiment({ ...experiment, title: e.target.value })
            }
          />
        </Field>
        <div className="mt-4 overflow-auto rounded-xl border border-white/10 bg-[radial-gradient(circle,rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:18px_18px]">
          <svg
            role="img"
            aria-label={t("graphLabel")}
            width={layout.width}
            height={layout.height}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
          >
            {layout.edges.map((e) => (
              <path
                key={e.id}
                d={e.pathD}
                fill="none"
                stroke={e.color}
                strokeWidth={2}
                strokeOpacity={0.8}
              />
            ))}
            {layout.nodes.map((n) => {
              const meta = STEP_META[n.step.kind];
              const active = n.step.id === selectedId;
              return (
                <g
                  key={n.step.id}
                  transform={`translate(${n.x},${n.y})`}
                  onClick={() => setSelectedId(n.step.id)}
                  className="cursor-pointer"
                >
                  <rect
                    width={n.width}
                    height={n.height}
                    rx={14}
                    fill="rgba(15,23,42,0.92)"
                    stroke={active ? "#38bdf8" : CATEGORY_TINT[meta.category]}
                    strokeWidth={active ? 2.5 : 1.2}
                  />
                  <rect
                    width={6}
                    height={n.height}
                    rx={3}
                    fill={CATEGORY_TINT[meta.category]}
                  />
                  <text
                    x={18}
                    y={28}
                    fill="#e2e8f0"
                    fontSize={14}
                    fontWeight={600}
                  >
                    {n.step.id}
                  </text>
                  <text
                    x={18}
                    y={50}
                    fill="#94a3b8"
                    fontSize={12}
                    fontFamily="monospace"
                  >
                    {n.step.kind}
                  </text>
                  <text
                    x={18}
                    y={78}
                    fill={CATEGORY_TINT[meta.category]}
                    fontSize={11}
                  >
                    {t("produces", { port: meta.produces })}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        {issues.length > 0 && (
          <ul className="mt-4 space-y-1 text-[13px] text-amber-200">
            {issues.map((i, idx) => (
              <li key={`${i.code}-${i.stepId ?? idx}`}>
                {t(`issues.${i.code}`, { step: i.stepId ?? "—" })}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        className="xl:col-span-2 2xl:col-span-1"
        title={
          selected ? t("inspector", { id: selected.id }) : t("inspectorEmpty")
        }
        action={
          selected && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setGuideOpen(!guideOpen)}
            >
              {guideOpen ? t("hideGuide") : t("showGuide")}
            </Button>
          )
        }
      >
        {selected && guideOpen && (
          <div className="mb-4 space-y-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3 text-[13px]">
            {catalog.isPending && <Spinner />}
            {!catalog.isPending && !guide && (
              <p className="text-slate-400">{t("guide.none")}</p>
            )}
            {guide && (
              <>
                <div className="font-semibold">{guide.title}</div>
                <p className="text-slate-300">{guide.tagline}</p>
                <div>
                  <span className="font-medium text-emerald-300">
                    {t("guide.measures")}
                  </span>{" "}
                  {guide.summary}
                </div>
                <div>
                  <span className="font-medium text-emerald-300">
                    {t("guide.when")}
                  </span>{" "}
                  {guide.when_to_use}
                </div>
                <div>
                  <span className="font-medium text-emerald-300">
                    {t("guide.how")}
                  </span>{" "}
                  {guide.how_to_use}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="font-medium text-emerald-300">
                      {t("guide.pros")}
                    </div>
                    <ul className="list-disc pl-4 text-slate-300">
                      {guide.pros.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="font-medium text-rose-300">
                      {t("guide.cons")}
                    </div>
                    <ul className="list-disc pl-4 text-slate-300">
                      {guide.cons.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="font-mono text-[12px] text-slate-400">
                  {t("guide.citation", { key: guide.citation_key })}
                </div>
              </>
            )}
          </div>
        )}
        {selected && (
          <div className="space-y-4">
            {STEP_META[selected.kind].accepts.length > 0 && (
              <div>
                <div className="mb-1 text-[13px] font-medium">
                  {t("inputs")}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {sources.length === 0 && (
                    <span className="text-[12px] text-slate-400">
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
                            ? disconnectStepsInDag(steps, s.id, selected.id)
                            : connectStepsInDag(steps, s.id, selected.id)
                        )
                      }
                      className={cn(
                        "rounded-md border px-2 py-1 font-mono text-[12px]",
                        wired.has(s.id)
                          ? "border-sky-400 bg-sky-400/15"
                          : "border-white/10 text-slate-400"
                      )}
                    >
                      {s.id}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="space-y-2" key={selected.id}>
              {params.map(([name, value]) => (
                <ParamInput
                  key={name}
                  name={name}
                  value={value}
                  onChange={(v) =>
                    setSteps(updateStepInDag(steps, selected.id, { [name]: v }))
                  }
                />
              ))}
            </div>
            {STEP_META[selected.kind].sweepable.length > 0 && (
              <div className="rounded-xl border border-white/10 p-3">
                <div className="mb-2 text-[13px] font-medium">
                  {t("sweep.title")}
                </div>
                {Object.entries(selected.sweep ?? {}).map(([p, vals]) => (
                  <div
                    key={p}
                    className="mb-1 flex items-center justify-between text-[12px]"
                  >
                    <span className="font-mono">
                      {p}: {JSON.stringify(vals)}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        const rest = { ...(selected.sweep ?? {}) };
                        delete rest[p];
                        setSteps(
                          updateStepInDag(steps, selected.id, { sweep: rest })
                        );
                      }}
                    >
                      {t("sweep.remove")}
                    </Button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <Select
                    className="h-8 text-[13px]"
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
                  <Input
                    className="h-8 text-[13px]"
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
                            [sweepParam]: parseSweepInput(sweepParam, sweepRaw),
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
            )}
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                setSteps(removeStepFromDag(steps, selected.id));
                setSelectedId(null);
              }}
            >
              {t("remove")}
            </Button>
          </div>
        )}
      </Panel>
      {saveOpen && <SaveTemplateModal onClose={() => setSaveOpen(false)} />}
    </div>
  );
}
