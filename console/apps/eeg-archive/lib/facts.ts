import type {
  ArchiveCsvDictionary,
  ArchiveFactBlock,
  ArchiveGlossary,
  ArchiveTrend,
} from "@console/lib/client";
import type { ArchiveFilters } from "./archive";

/**
 * The fact sheets' and the CSV's pure helpers (backend OPS-0008, plan V5 A3): paths,
 * file names, how a value and a change read, a block's measures by group, the CSV's
 * dictionary as Markdown. The sheets themselves (labels, units, meanings) come from
 * bt-ops in English, the language of the data dictionary; only the page's frame is
 * translated.
 */

export type FactsOf = "recording" | "person";

/** The fact sheet's path of a recording or a person. */
export function factsPath(of: FactsOf, key: string): string {
  return of === "recording"
    ? `archive/recordings/${key}/facts`
    : `archive/people/${key}/facts`;
}

/** The CSV's path for the list's `filters` (no paging: the whole selection). */
export function csvPath(filters: ArchiveFilters): string {
  const params = new URLSearchParams();
  if (filters.protocol) params.set("protocol", filters.protocol);
  if (filters.device) params.set("device", filters.device);
  if (filters.quality) params.set("quality", filters.quality);
  if (filters.reve) params.set("has_reve", String(filters.reve === "yes"));
  const text = params.toString();
  return text ? `archive/blocks.csv?${text}` : "archive/blocks.csv";
}

/** A downloaded sheet's name: environment, subject and key, never anything else. */
export function factsFilename(
  env: string | null,
  of: FactsOf,
  key: string,
  ext: "md" | "json"
): string {
  return `fact-sheet-${env ?? "home"}-${of}-${key}.${ext}`;
}

const SHARE = "share 0-1";

/** A measure's value as a sheet shows it: shares as percent, else four digits. */
export function formatValue(value: number | null | undefined, unit: string) {
  if (value === null || value === undefined || !Number.isFinite(value))
    return "–";
  if (unit === SHARE) return `${(value * 100).toFixed(1)} %`;
  if (value !== 0 && Math.abs(value) < 1e-3) return value.toExponential(2);
  return String(Number(value.toPrecision(4)));
}

/** A difference between sessions: percentage points for shares, signed. */
export function formatChange(value: number | null | undefined, unit: string) {
  if (value === null || value === undefined || !Number.isFinite(value))
    return "–";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "±";
  const size = Math.abs(value);
  if (unit === SHARE) return `${sign}${(size * 100).toFixed(1)} pts`;
  if (size !== 0 && size < 1e-3) return `${sign}${size.toExponential(2)}`;
  return `${sign}${Number(size.toPrecision(4))}`;
}

/** The measure groups in the order a block shows them. */
export const GROUPS = [
  "block",
  "power",
  "reve",
  "behaviour",
  "dynamics",
  "heart",
] as const;
export type Group = (typeof GROUPS)[number];

export interface MeasureRow {
  key: string;
  label: string;
  meaning: string | null;
  value: number;
  unit: string;
}

/**
 * A block's measures by group, in `GROUPS` order (a group bt-ops adds later comes
 * last), each with its label and meaning from the glossary.
 */
export function measureGroups(
  block: ArchiveFactBlock,
  glossary: readonly ArchiveGlossary[]
): { group: string; rows: MeasureRow[] }[] {
  const byKey = new Map(glossary.map((g) => [g.key, g]));
  const groups = new Map<string, MeasureRow[]>();
  for (const m of block.measures) {
    const g = byKey.get(m.key);
    const rows = groups.get(m.group) ?? [];
    rows.push({
      key: m.key,
      label: g?.label ?? m.key,
      meaning: g?.meaning ?? null,
      value: m.value,
      unit: m.unit,
    });
    groups.set(m.group, rows);
  }
  const rank = (g: string) => {
    const at = (GROUPS as readonly string[]).indexOf(g);
    return at < 0 ? GROUPS.length : at;
  };
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([group, rows]) => ({ group, rows }));
}

/** Trends by block, in the order bt-ops lists them (blocks as first met). */
export function trendsByBlock(
  trends: readonly ArchiveTrend[]
): { block: string; trends: ArchiveTrend[] }[] {
  const out: { block: string; trends: ArchiveTrend[] }[] = [];
  for (const t of trends) {
    const last = out[out.length - 1];
    if (last && last.block === t.block) last.trends.push(t);
    else out.push({ block: t.block, trends: [t] });
  }
  return out;
}

/**
 * A trend's points as an SVG polyline in a `width` x `height` box, x by day, y by
 * value (higher up); a flat series sits in the middle.
 */
export function sparkline(
  trend: ArchiveTrend,
  width: number,
  height: number,
  pad = 2
): string {
  const days = trend.points.map((p) => p.day);
  const values = trend.points.map((p) => p.value);
  const d0 = Math.min(...days);
  const d1 = Math.max(...days);
  const v0 = Math.min(...values);
  const v1 = Math.max(...values);
  const x = (d: number) =>
    d1 === d0 ? width / 2 : pad + ((d - d0) / (d1 - d0)) * (width - 2 * pad);
  const y = (v: number) =>
    v1 === v0
      ? height / 2
      : height - pad - ((v - v0) / (v1 - v0)) * (height - 2 * pad);
  return trend.points
    .map((p) => `${x(p.day).toFixed(1)},${y(p.value).toFixed(1)}`)
    .join(" ");
}

function cell(text: string): string {
  return text.replace(/\s+/g, " ").replace(/\|/g, "\\|");
}

/** The CSV's data dictionary as a Markdown file, to keep beside the data. */
export function dictionaryMarkdown(dictionary: ArchiveCsvDictionary): string {
  const lines = [
    "# EEG archive CSV: data dictionary",
    "",
    `Format \`${dictionary.format}\`, one row per recording x block.`,
    "",
    "| Column | Type | Unit | Meaning |",
    "|---|---|---|---|",
    ...dictionary.columns.map(
      (c) =>
        `| \`${c.name}\` | ${c.type} | ${cell(c.unit) || "-"} | ${cell(c.meaning)} |`
    ),
    "",
    "## Reading the file",
    "",
    ...dictionary.notes.map((n) => `- ${n}`),
    "",
  ];
  return lines.join("\n");
}

/**
 * Hands `text` to the browser as a file called `name`. A blob URL lives only as long as
 * the click needs it.
 */
export function saveFile(name: string, type: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
