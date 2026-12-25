/** One line of a list of amounts: a name, a bar as long as its part of the most, the number. */
export function BarRow({
  label,
  value,
  max,
  shown = String(value),
  title,
}: {
  label: string;
  value: number;
  max: number;
  /** The number as it is written, where it says more than itself. */
  shown?: string;
  title?: string;
}) {
  return (
    <div className="flex items-center gap-3 text-[14px]">
      <span className="w-36 shrink-0 text-ink-2 max-sm:w-28">{label}</span>
      <div
        aria-hidden
        className="h-2 min-w-6 flex-1 overflow-hidden rounded-full bg-surface-2"
      >
        <div
          className="h-full rounded-full bg-ink transition-[width] duration-(--m-slow)"
          style={{ width: `${max ? (value / max) * 100 : 0}%` }}
          title={title}
        />
      </div>
      <span className="min-w-10 text-right tabular-nums">{shown}</span>
    </div>
  );
}
