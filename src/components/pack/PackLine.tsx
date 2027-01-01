/**
 * What "How it is going" says of the backpack: the pack with its days and what comes
 * next, or what is waiting at home; with none now and one before, what a game today
 * begins. One line, one thing to press: it opens "Your backpack". Nothing at all when
 * there is nothing to say (`packLine`).
 */
import { useTranslations } from "next-intl";
import Link from "next/link";
import { GlassIcon } from "@/components/glass";
import type { PackLine as Line } from "@/lib/streak";
import { Pack } from "./Pack";
import { BACKPACK_HREF } from "./PackPill";
import { usePackWords } from "./words";

export function PackLine({ line }: { line: Line }) {
  const t = useTranslations("backpack");
  const words = usePackWords();
  const shown = line.kind === "pack" ? line.shown : null;
  const next = shown && words.next(shown.pack);
  const what = shown
    ? (words.waitingLine(shown) ??
      `${words.name(shown.pack)}.${next ? ` ${next}` : ""}`)
    : t("again");
  return (
    <Link
      href={BACKPACK_HREF}
      className="g-pack-line pressable"
      // whether today is in the days is said to who listens, as the pack shows it
      aria-label={shown ? `${words.heard(shown)}. ${what}` : what}
    >
      {shown && (
        <Pack level={shown.pack.level} state={shown.state} height={36} />
      )}
      <span className="min-w-0 flex-1">
        {shown && <b className="g-small block">{words.days(shown)}</b>}
        <span className="g-small block">{what}</span>
      </span>
      <GlassIcon name="next" size={20} className="g-band-next" />
    </Link>
  );
}
