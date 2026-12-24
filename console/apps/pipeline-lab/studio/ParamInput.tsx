"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Field, Input, Select, Textarea, cn } from "@/components/ui";
import { withinSpec, type ParamSpec } from "./lib/dag";

/**
 * Edits one parameter of a step. With a spec (`PARAM_SPECS`, the backend's limits) a
 * choice is a select, a switch a checkbox, a list of choices a row of toggles and a
 * number a number field that says its range and turns amber outside it (an empty
 * nullable number is null: the backend picks). Without one, numbers, booleans and text
 * are edited inline and the rest as JSON.
 */
export function ParamInput({
  name,
  value,
  spec,
  onChange,
}: {
  name: string;
  value: unknown;
  spec?: ParamSpec;
  onChange: (v: unknown) => void;
}) {
  const t = useTranslations("console.pipelineLab.studio.canvas.param");
  const [draft, setDraft] = useState(() => JSON.stringify(value));
  const [numberDraft, setNumberDraft] = useState(() =>
    value === null || value === undefined ? "" : String(value)
  );

  if (spec?.type === "bool" || typeof value === "boolean") {
    return (
      <label className="flex items-center gap-2 text-[13px]">
        <input
          type="checkbox"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="font-mono">{name}</span>
      </label>
    );
  }

  if (spec?.type === "enum") {
    return (
      <Field label={name}>
        <Select
          className="h-8 font-mono text-[13px]"
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
        >
          {spec.options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </Select>
      </Field>
    );
  }

  if (spec?.type === "multi") {
    const chosen = new Set(Array.isArray(value) ? value.map(String) : []);
    return (
      <Field label={name}>
        <div className="flex flex-wrap gap-1.5">
          {spec.options.map((o) => (
            <button
              key={o}
              type="button"
              aria-pressed={chosen.has(o)}
              onClick={() => {
                const next = new Set(chosen);
                if (next.has(o)) next.delete(o);
                else next.add(o);
                onChange(spec.options.filter((x) => next.has(x)));
              }}
              className={cn(
                "rounded-md border px-2 py-0.5 font-mono text-[12px]",
                chosen.has(o)
                  ? "border-sky-400 bg-sky-400/15"
                  : "border-white/10 text-slate-400"
              )}
            >
              {o}
            </button>
          ))}
        </div>
      </Field>
    );
  }

  if (spec?.type === "number") {
    const ok = withinSpec(spec, value);
    const range =
      spec.min !== undefined && spec.max !== undefined
        ? t(spec.exclusiveMin ? "rangeOpen" : "range", {
            min: spec.min,
            max: spec.max,
          })
        : "";
    return (
      <Field
        label={name}
        hint={spec.nullable ? t("rangeAuto", { range }) : range}
      >
        <Input
          type="number"
          inputMode="decimal"
          step={spec.integer ? 1 : "any"}
          min={spec.min}
          max={spec.max}
          placeholder={spec.nullable ? t("auto") : undefined}
          aria-invalid={!ok}
          className={cn(
            "h-8 font-mono text-[13px]",
            !ok && "border-amber-400 text-amber-100"
          )}
          value={numberDraft}
          onChange={(e) => {
            const raw = e.target.value;
            setNumberDraft(raw);
            if (raw.trim() === "") onChange(spec.nullable ? null : NaN);
            else onChange(Number(raw));
          }}
        />
      </Field>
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
