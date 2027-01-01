"use client";

/**
 * The questions themselves, one under the other: a choice, a scale of five, a number.
 * Both questionnaires use them, the one before a recording and the two at home. A
 * built-in answer has a drawing of ours (`drawings.tsx`); an item or an answer a person
 * wrote keeps what they wrote, their own signs included.
 */
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ContextDrawing, drawingOf } from "@/components/context/drawings";
import { useContextWords } from "@/components/context/contextWords";
import { Input, cn } from "@/components/ui";
import {
  type ContextAnswers,
  type ContextItem,
  parseNumber,
  toggleOption,
} from "@/lib/context";

export function ContextFields({
  items,
  answers,
  onChange,
}: {
  items: readonly ContextItem[];
  answers: ContextAnswers;
  onChange: (update: (current: ContextAnswers) => ContextAnswers) => void;
}) {
  const set = (key: string, value: ContextAnswers[string] | undefined) =>
    onChange((current) => {
      const next = { ...current };
      if (value === undefined) delete next[key];
      else next[key] = value;
      return next;
    });
  return (
    <div className="space-y-7">
      {items.map((item) => (
        <Question
          key={item.key}
          item={item}
          value={answers[item.key]}
          onChange={(value) => set(item.key, value)}
        />
      ))}
    </div>
  );
}

function Question({
  item,
  value,
  onChange,
}: {
  item: ContextItem;
  value: ContextAnswers[string] | undefined;
  onChange: (value: ContextAnswers[string] | undefined) => void;
}) {
  const t = useTranslations("context");
  const words = useContextWords();
  const title = words.item(item);
  const hint =
    words.hint(item) ?? (item.kind === "multi" ? t("pickAll") : null);
  const [raw, setRaw] = useState(
    typeof value === "number" ? String(value) : ""
  );

  return (
    <fieldset>
      <legend className="mb-1 font-medium">
        <span className="inline-flex items-center gap-2 align-middle">
          {item.custom ? item.emoji : <ContextDrawing item={item.key} />}
          {title}
        </span>
      </legend>
      {hint && <p className="type-caption mb-2 text-ink-3">{hint}</p>}
      {item.kind === "number" ? (
        <Input
          type="number"
          inputMode="decimal"
          className="mt-1 max-w-32"
          min={item.minimum ?? undefined}
          max={item.maximum ?? undefined}
          step={item.step ?? undefined}
          value={raw}
          aria-label={title}
          onChange={(e) => {
            setRaw(e.target.value);
            onChange(parseNumber(item, e.target.value));
          }}
        />
      ) : item.kind === "scale" ? (
        <div
          role="radiogroup"
          aria-label={title}
          className="mt-1 grid grid-cols-5 gap-1.5"
        >
          {item.options.map((option) => {
            const point = Number(option.key);
            const active = value === point;
            const label = words.point(item, option.key);
            return (
              <button
                key={option.key}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={label ?? option.key}
                onClick={() => onChange(active ? undefined : point)}
                className={cn(
                  "pressable flex min-h-16 flex-col items-center justify-start gap-1 rounded-[var(--radius-control)] border px-1 py-2 text-center",
                  active
                    ? "border-accent bg-accent-soft text-ink"
                    : "border-hairline text-ink-2 hover:bg-surface-2"
                )}
              >
                <span className="text-[1.4em] leading-none" aria-hidden>
                  {item.custom
                    ? option.emoji || option.key
                    : (drawingOf(item.key, option.key) && (
                        <ContextDrawing
                          item={item.key}
                          option={option.key}
                          size={34}
                        />
                      )) ||
                      option.key}
                </span>
                {label && (
                  <span className="text-[0.72em] leading-tight">{label}</span>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div
          role={item.kind === "single" ? "radiogroup" : "group"}
          aria-label={title}
          className="mt-1 flex flex-wrap gap-1.5"
        >
          {item.options.map((option) => {
            const active =
              item.kind === "multi"
                ? Array.isArray(value) && value.includes(option.key)
                : value === option.key;
            return (
              <button
                key={option.key}
                type="button"
                role={item.kind === "single" ? "radio" : "checkbox"}
                aria-checked={active}
                onClick={() =>
                  onChange(
                    item.kind === "multi"
                      ? toggleOption(item, value, option.key)
                      : active
                        ? undefined
                        : option.key
                  )
                }
                className={cn(
                  "pressable inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 ",
                  active
                    ? "border-accent bg-accent-soft text-ink"
                    : "border-hairline text-ink-2 hover:bg-surface-2"
                )}
              >
                {option.custom
                  ? option.emoji && <span aria-hidden>{option.emoji}</span>
                  : !item.custom && (
                      <ContextDrawing item={item.key} option={option.key} />
                    )}
                {words.option(item, option)}
              </button>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}
