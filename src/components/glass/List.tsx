/** Rows: settings, plans' ticks, a game's steps, links with a picture. */
import Link from "next/link";
import { type HueName, HUES } from "@/components/coins/games";
import { cn } from "@/components/ui";
import { Panel, type Tone } from "./Panel";
import { GlassIcon } from "./icons";

/**
 * Rows on one panel, with a line between them. Their `label` names the group to whoever
 * listens; with `heading` it is also written above them, where a page has several.
 */
export function Rows({
  label,
  heading = false,
  children,
}: {
  label?: string;
  heading?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Panel
      tone="strong"
      pad={false}
      role={label ? "group" : undefined}
      aria-label={label}
      className="g-rows overflow-hidden"
    >
      {heading && label && <h2 className="g-rows-title g-heading">{label}</h2>}
      {children}
    </Panel>
  );
}

/** A setting: its name, its value, and where to change it. */
export function ListRow({
  title,
  value,
  href,
  onClick,
}: {
  title: React.ReactNode;
  value?: React.ReactNode;
  href?: string;
  onClick?: () => void;
}) {
  const inside = (
    <>
      <b className="min-w-0 flex-1">{title}</b>
      {value && <span className="max-w-[62%] text-right">{value}</span>}
      {(href || onClick) && <GlassIcon name="next" size={20} stroke={2.6} />}
    </>
  );
  if (href)
    return (
      <Link href={href} className="g-row pressable">
        {inside}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className="g-row pressable">
        {inside}
      </button>
    );
  return <div className="g-row">{inside}</div>;
}

/**
 * One thing on a panel of its own: a picture (a coin, an icon on a disc), a name, a
 * line, a note on the right. A link when it has an address.
 */
export function Card({
  art,
  title,
  sub,
  note,
  href,
  tone,
  arrow = false,
}: {
  art?: React.ReactNode;
  title: React.ReactNode;
  sub?: React.ReactNode;
  note?: React.ReactNode;
  href?: string;
  tone?: Tone;
  arrow?: boolean;
}) {
  const inside = (
    <>
      {art}
      <span className="g-row-words">
        <span className="g-heading">{title}</span>
        {sub && <span>{sub}</span>}
      </span>
      {note && <span className="whitespace-nowrap">{note}</span>}
      {arrow && <GlassIcon name="next" size={22} stroke={2.6} />}
    </>
  );
  const shared = {
    tone,
    pad: false,
    className: cn("g-row py-2.5 pl-2.5", !!href && "pressable"),
  };
  return href ? (
    <Panel as={Link} href={href} {...shared}>
      {inside}
    </Panel>
  ) : (
    <Panel {...shared}>{inside}</Panel>
  );
}

/**
 * An icon on a disc, beside a `Card`'s words: in the navy of what is pressed, or in a
 * game's own colour (`hue`) on that game's page.
 */
export function IconDisc({
  hue,
  children,
}: {
  hue?: HueName;
  children: React.ReactNode;
}) {
  return (
    <span
      aria-hidden
      className="flex h-[60px] w-[60px] flex-none items-center justify-center rounded-full"
      style={
        hue
          ? { background: HUES[hue].main, color: HUES[hue].on }
          : { background: "var(--g-active)", color: "var(--g-on-active)" }
      }
    >
      {children}
    </span>
  );
}

/** What a plan gives, or what is true of the headband: short lines with a tick. */
export function Ticks({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {items.map((item, i) => (
        <li key={i} className="g-small flex gap-2.5">
          <GlassIcon
            name="tick"
            size="1.2em"
            stroke={3}
            className="text-(--g-strong)"
          />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** How a game is played, in order, numbered on discs of its colour. */
export function Steps({
  hue,
  items,
}: {
  hue: HueName;
  items: React.ReactNode[];
}) {
  return (
    <ol className="m-0 flex list-none flex-col gap-3.5 p-0">
      {items.map((item, i) => (
        <li key={i} className="g-body flex items-center gap-3.5">
          <span
            aria-hidden
            className="flex h-10 w-10 flex-none items-center justify-center rounded-full font-bold"
            style={{ background: HUES[hue].tint, color: HUES[hue].ink }}
          >
            {i + 1}
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  );
}
