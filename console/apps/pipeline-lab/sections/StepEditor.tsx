"use client";

import { useTranslations } from "next-intl";
import { Button, Field, Input, Select, cn } from "@/components/ui";
import {
  COVERS,
  ENCODE_MODELS,
  STORED_MODELS,
  zooModel,
  FITS,
  KINDS,
  MAX_STEPS,
  MAX_VARIANTS,
  METHODS,
  NAV_TARGETS,
  NEURO_MEASURES,
  PRODUCES,
  SCOPES,
  SWEEPABLE,
  type Step,
  type StepKind,
  type StepProblem,
  TEMPLATES,
  type Template,
  VALIDATIONS,
  newStep,
  parseSweep,
  removeStep,
  sources,
  sweepText,
  templateSteps,
  updateStep,
  variantCount,
} from "../lib/steps";

type Change = Partial<Record<string, unknown>>;

/** A number field that keeps what is typed and reports a number, or null when empty. */
function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step,
  placeholder,
}: {
  label: string;
  value: number | null | undefined;
  onChange: (value: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
}) {
  return (
    <Field label={label}>
      <Input
        type="number"
        min={min}
        max={max}
        step={step ?? "any"}
        placeholder={placeholder}
        value={value === null || value === undefined ? "" : value}
        onChange={(e) =>
          onChange(e.target.value === "" ? null : e.target.valueAsNumber)
        }
      />
    </Field>
  );
}

/** Checkboxes over a closed list (measures, validations); at least one stays. */
function Checks<T extends string>({
  label,
  all,
  value,
  onChange,
  name,
}: {
  label: string;
  all: readonly T[];
  value: readonly T[];
  onChange: (value: T[]) => void;
  name: (v: T) => string;
}) {
  return (
    <fieldset className="grid gap-1.5">
      <legend className="text-[13px] font-medium text-ink-2">{label}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
        {all.map((v) => (
          <label key={v} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={value.includes(v)}
              onChange={(e) => {
                const next = e.target.checked
                  ? all.filter((x) => x === v || value.includes(x))
                  : value.filter((x) => x !== v);
                if (next.length) onChange(next);
              }}
            />
            {name(v)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** One step: its id, what it reads, its parameters and its sweeps. */
function StepCard({
  step,
  steps,
  problems,
  onChange,
  onRemove,
}: {
  step: Step;
  steps: readonly Step[];
  problems: string[];
  onChange: (changes: Change) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("console.pipelineLab.editor");
  const options = sources(steps, step.kind, step.id);
  const sweepable = SWEEPABLE[step.kind] ?? [];
  return (
    <li
      className={cn(
        "grid gap-3 rounded-md border p-4",
        problems.length ? "border-danger" : "border-hairline"
      )}
      aria-label={t("stepLabel", {
        id: step.id,
        kind: t(`kinds.${step.kind}`),
      })}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[12px] text-ink-2">
          {t(`kinds.${step.kind}`)}
        </span>
        <span className="text-[13px] text-ink-3">
          {t("makes", { what: t(`carries.${PRODUCES[step.kind]}`) })}
        </span>
        <span className="flex-1" />
        <Button variant="ghost" size="sm" onClick={onRemove}>
          {t("remove")}
        </Button>
      </div>
      <p className="text-[13px] text-ink-3">{t(`help.${step.kind}`)}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("id")}>
          <Input
            value={step.id}
            maxLength={40}
            onChange={(e) => onChange({ id: e.target.value })}
          />
        </Field>
        {step.kind === "join" ? (
          <fieldset className="grid gap-1.5 sm:col-span-2">
            <legend className="text-[13px] font-medium text-ink-2">
              {t("reads")}
            </legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
              {options.map((o) => (
                <label key={o.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={step.input.includes(o.id)}
                    onChange={(e) =>
                      onChange({
                        input: e.target.checked
                          ? [...step.input, o.id].slice(0, 4)
                          : step.input.filter((i) => i !== o.id),
                      })
                    }
                  />
                  {o.id}
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          step.kind !== "encode" &&
          "input" in step && (
            <Field label={t("reads")}>
              <Select
                value={step.input ?? ""}
                onChange={(e) => onChange({ input: e.target.value })}
              >
                {!options.some((o) => o.id === step.input) && (
                  <option value={step.input ?? ""}>
                    {step.input || t("chooseInput")}
                  </option>
                )}
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id}
                  </option>
                ))}
              </Select>
            </Field>
          )
        )}
        {step.kind === "encode" && (
          <Field label={t("model")}>
            <Select
              value={step.model}
              onChange={(e) => onChange({ model: e.target.value })}
            >
              {ENCODE_MODELS.map((m) => {
                const zoo = zooModel(m);
                return (
                  <option key={m} value={m}>
                    {zoo === null
                      ? t(`models.${m as (typeof STORED_MODELS)[number]}`)
                      : t(zoo.random ? "models.zooRandom" : "models.zoo", {
                          name: zoo.name,
                        })}
                  </option>
                );
              })}
            </Select>
          </Field>
        )}
        {step.kind === "reduce" && (
          <>
            <Field label={t("scope")}>
              <Select
                value={step.scope}
                onChange={(e) => onChange({ scope: e.target.value })}
              >
                {SCOPES.map((s) => (
                  <option key={s} value={s}>
                    {t(`scopes.${s}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <NumberField
              label={t("variance")}
              value={step.variance}
              min={0.51}
              max={0.99}
              step={0.01}
              onChange={(v) => onChange({ variance: v ?? 0.9 })}
            />
            <Field label={t("method")}>
              <Select
                value={step.method ?? "pca"}
                onChange={(e) => onChange({ method: e.target.value })}
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(`methods.${m}`)}
                  </option>
                ))}
              </Select>
            </Field>
            {step.method === "tsne" && (
              <NumberField
                label={t("perplexity")}
                value={step.perplexity}
                min={5}
                max={100}
                step={1}
                onChange={(v) => onChange({ perplexity: v ?? 30 })}
              />
            )}
          </>
        )}
        {step.kind === "graph" && (
          <>
            <Field label={t("cover")}>
              <Select
                value={step.method ?? "fixed"}
                onChange={(e) =>
                  // each cover has its own radius parameter: start the new one automatic
                  onChange({
                    method: e.target.value,
                    epsilon: null,
                    delta: null,
                  })
                }
              >
                {COVERS.map((c) => (
                  <option key={c} value={c}>
                    {t(`covers.${c}`)}
                  </option>
                ))}
              </Select>
            </Field>
            {(step.method ?? "fixed") === "fixed" ? (
              <NumberField
                label={t("epsilon")}
                value={step.epsilon}
                placeholder={t("auto")}
                onChange={(v) => onChange({ epsilon: v })}
              />
            ) : (
              <>
                <NumberField
                  label={t("delta")}
                  value={step.delta}
                  placeholder={t("auto")}
                  min={0.01}
                  max={100}
                  step={0.1}
                  onChange={(v) => onChange({ delta: v })}
                />
                <NumberField
                  label={t("k")}
                  value={step.k}
                  min={2}
                  max={50}
                  step={1}
                  onChange={(v) => onChange({ k: v ?? 10 })}
                />
              </>
            )}
            <NumberField
              label={t("scale")}
              value={step.scale}
              min={0.2}
              max={5}
              step={0.05}
              onChange={(v) => onChange({ scale: v ?? 1 })}
            />
            {(step.method ?? "fixed") !== "fixed" && (
              <p className="text-[13px] text-ink-3 sm:col-span-2">
                {t("coverHint")}
              </p>
            )}
          </>
        )}
        {step.kind === "neurometrics" && (
          <Field label={t("fit")}>
            <Select
              value={step.fit}
              onChange={(e) => onChange({ fit: e.target.value })}
            >
              {FITS.map((f) => (
                <option key={f} value={f}>
                  {t(`fits.${f}`)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {step.kind === "nf_target" && (
          <NumberField
            label={t("alpha")}
            value={step.alpha}
            min={0.0001}
            max={10000}
            onChange={(v) => onChange({ alpha: v ?? 1 })}
          />
        )}
        {step.kind === "navigation" && (
          <>
            <NumberField
              label={t("lam")}
              value={step.lam}
              min={0}
              max={20}
              step={0.5}
              onChange={(v) => onChange({ lam: v ?? 4 })}
            />
            <NumberField
              label={t("temperature")}
              value={step.temperature}
              min={0}
              max={0.25}
              step={0.01}
              onChange={(v) => onChange({ temperature: v ?? 0.08 })}
            />
            <Field label={t("target")}>
              <Select
                value={step.target}
                onChange={(e) => onChange({ target: e.target.value })}
              >
                {NAV_TARGETS.map((g) => (
                  <option key={g} value={g}>
                    {t(`targets.${g}`)}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        )}
      </div>
      {step.kind === "neurometrics" && (
        <Checks
          label={t("measures")}
          all={NEURO_MEASURES}
          value={step.measures ?? [...NEURO_MEASURES]}
          onChange={(measures) => onChange({ measures })}
          name={(m) => t(`neuro.${m}`)}
        />
      )}
      {step.kind === "classify" && (
        <Checks
          label={t("validation")}
          all={VALIDATIONS}
          value={step.validation ?? [...VALIDATIONS]}
          onChange={(validation) => onChange({ validation })}
          name={(v) => t(`validations.${v}`)}
        />
      )}
      {sweepable.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {sweepable.map((param) => (
            <Field
              key={param}
              label={t("sweep", { param })}
              hint={t("sweepHint")}
            >
              <Input
                defaultValue={sweepText(step.sweep?.[param])}
                placeholder={t("noSweep")}
                onBlur={(e) => {
                  const values = parseSweep(param, e.target.value);
                  const sweep = { ...(step.sweep ?? {}) };
                  if (values.length) sweep[param] = values;
                  else delete sweep[param];
                  onChange({ sweep });
                }}
              />
            </Field>
          ))}
        </div>
      )}
      {problems.length > 0 && (
        <ul role="alert" className="grid gap-0.5 text-[13px] text-danger">
          {problems.map((p) => (
            <li key={p}>{t(`problems.${p as StepProblem[0]}`)}</li>
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * The step editor: start from a template, then add, remove and wire steps, set their
 * parameters and sweeps. Each step reads only steps that make what it needs; what the
 * editor can check is checked here, the rest by bt-ops when the run is sent.
 */
export function StepEditor({
  steps,
  unit,
  question,
  problems,
  onChange,
  onUnit,
}: {
  steps: Step[];
  unit: "recording_block" | "person_label";
  question: "explore" | "ab" | "retest";
  problems: StepProblem[];
  onChange: (steps: Step[]) => void;
  onUnit: (unit: "recording_block" | "person_label") => void;
}) {
  const t = useTranslations("console.pipelineLab.editor");
  const general = problems.filter(([, id]) => id === "").map(([code]) => code);
  const variants = variantCount(steps);
  const use = (template: Template) => {
    onChange(templateSteps(template, question));
    onUnit(template.unit);
  };
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <h4 className="text-[13px] font-semibold text-ink-2">
          {t("templates")}
        </h4>
        <div className="grid gap-2 sm:grid-cols-2">
          {TEMPLATES.map((template) => (
            <button
              key={template.key}
              type="button"
              onClick={() => use(template)}
              className="grid gap-0.5 rounded-md border border-hairline p-3 text-left hover:bg-surface-2"
            >
              <span className="font-medium">
                {t(`template.${template.key}.title`)}
              </span>
              <span className="text-[13px] text-ink-3">
                {t(`template.${template.key}.text`)}
              </span>
              {template.ab && question !== "ab" && (
                <span className="text-[12px] text-ink-3">{t("abOnly")}</span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="sm:max-w-xs">
        <Field label={t("unit")}>
          <Select
            value={unit}
            onChange={(e) => onUnit(e.target.value as typeof unit)}
          >
            <option value="recording_block">
              {t("units.recording_block")}
            </option>
            <option value="person_label">{t("units.person_label")}</option>
          </Select>
        </Field>
      </div>
      <ol className="grid gap-3">
        {steps.map((step, i) => (
          <StepCard
            key={`${i}-${step.kind}-${JSON.stringify(step.sweep ?? {})}`}
            step={step}
            steps={steps}
            problems={[
              ...new Set(
                problems
                  .filter(([, id]) => id === step.id)
                  .map(([code]) => code)
              ),
            ]}
            onChange={(changes) =>
              onChange(updateStep(steps, step.id, changes))
            }
            onRemove={() => onChange(removeStep(steps, step.id))}
          />
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label={t("add")}
          value=""
          disabled={steps.length >= MAX_STEPS}
          onChange={(e) => {
            if (e.target.value)
              onChange([...steps, newStep(steps, e.target.value as StepKind)]);
          }}
          className="w-56"
        >
          <option value="">{t("add")}</option>
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`kinds.${k}`)}
            </option>
          ))}
        </Select>
        <span className="text-[13px] text-ink-3">
          {t("variants", { n: variants, max: MAX_VARIANTS })}
        </span>
      </div>
      {general.length > 0 && (
        <ul role="alert" className="grid gap-0.5 text-[13px] text-danger">
          {general.map((p) => (
            <li key={p}>{t(`problems.${p}`)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
