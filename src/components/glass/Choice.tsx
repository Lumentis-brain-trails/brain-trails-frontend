"use client";

/** Choosing: a few words in a row, one of several people, on or off, a line of text. */
import { useId } from "react";
import { Panel } from "./Panel";
import { GlassIcon } from "./icons";

/** Two or three short answers side by side; they wrap when the text is large. */
export function Segments<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  /** What is being chosen, for a screen reader. */
  legend: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="g-segments">
      <legend className="sr-only">{legend}</legend>
      {options.map((o) => (
        <label key={o.value} className="g-segment g-focus">
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
          />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}

/** One of several, each with a picture and a line: who keeps you company. */
export function RadioRows<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: {
    value: T;
    title: React.ReactNode;
    text?: React.ReactNode;
    art?: React.ReactNode;
  }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <Panel
      as="fieldset"
      tone="strong"
      pad={false}
      className="g-rows m-0 min-w-0 border-0 p-0"
    >
      <legend className="sr-only">{legend}</legend>
      {options.map((o) => (
        <label key={o.value} className="g-row cursor-pointer">
          <input
            type="radio"
            className="g-radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
          />
          {o.art}
          <span className="g-row-words">
            <b className="g-body">{o.title}</b>
            {o.text && <span>{o.text}</span>}
          </span>
        </label>
      ))}
    </Panel>
  );
}

/** On or off, at once: no button to save it. Goes inside `Rows`. */
export function SwitchRow({
  title,
  hint,
  checked,
  disabled,
  onChange,
}: {
  title: React.ReactNode;
  hint?: React.ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <label className="g-row cursor-pointer">
      <span className="g-row-words">
        <b id={id}>{title}</b>
        {hint && <span id={`${id}-hint`}>{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="g-switch"
        checked={checked}
        disabled={disabled}
        aria-labelledby={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}

/** A line of text with its name above it and, when wrong, what to do under it. */
export function TextField({
  label,
  hint,
  error,
  ...input
}: {
  label: string;
  hint?: string;
  error?: string;
} & Omit<React.ComponentPropsWithRef<"input">, "id" | "className">) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="g-small font-bold">
        {label}
      </label>
      <input
        id={id}
        className="g-field"
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        {...input}
      />
      {/* what is wrong is told by its mark and its words: the mark in amber, the
          words in ink and bold, never by a colour alone */}
      {note && (
        <span
          id={`${id}-note`}
          className={error ? "g-small flex gap-2 font-bold" : "g-small"}
        >
          {error && <ProblemMark />}
          {note}
        </span>
      )}
    </div>
  );
}

/** The mark of a problem, beside its words: an exclamation mark on a deep amber disc. */
export function ProblemMark({ size = 24 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="flex flex-none items-center justify-center rounded-full"
      style={{
        width: size,
        height: size,
        background: "var(--g-warm)",
        color: "var(--g-solid)",
      }}
    >
      <GlassIcon name="alert" size="70%" stroke={3} />
    </span>
  );
}
