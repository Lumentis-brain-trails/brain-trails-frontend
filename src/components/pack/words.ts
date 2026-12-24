/**
 * The backpack's words: a pack's name, what it is, what the next one brings, its
 * days, and what is waiting at home after days away. One place, so that Today's
 * pack, the line on "How it is going" and the page say the same.
 *
 * What the days away took is said plainly and kindly: the pieces are "waiting at
 * home", never lost, and nobody is blamed (`lib/streak.ts`).
 */
import { useTranslations } from "next-intl";

import {
  PACKS,
  type Pack,
  type PackLevel,
  type PackShown,
  type Piece,
  packAt,
  piecesSaid,
} from "@/lib/streak";

/** The levels a sentence announces: every one but the first. */
type Coming = "2" | "3" | "4" | "5" | "6" | "7" | "8";

/** How many pieces the page names before it counts the rest; a line names one. */
export const NAMED_ON_PAGE = 3;
export const NAMED_IN_LINE = 1;

export function usePackWords() {
  const t = useTranslations("backpack");
  const name = (pack: Pack) => t(`pack.name.${pack.kind}`);
  /** "the lamp", "the lamp and the walking pole", "the lamp, the pole and 3 other things". */
  const things = (pieces: readonly Piece[], named: number) => {
    const said = piecesSaid(pieces, named);
    const parts = said.named.map((piece) => t(`pack.piece.${piece}`));
    if (said.others > 0) parts.push(t("away.others", { count: said.others }));
    return parts.length === 1
      ? parts[0]
      : t("away.and", {
          first: parts.slice(0, -1).join(", "),
          last: parts[parts.length - 1],
        });
  };
  /** "6 days on the trail", and that today is not in them yet when it is not. */
  const heard = (shown: PackShown) =>
    t(shown.state === "full" ? "days" : "open", { days: shown.days });
  /** "For now the lamp is waiting at home."; null when nothing went. */
  const waitingShort = (shown: PackShown) =>
    shown.waiting.length === 0
      ? null
      : t("away.short", {
          count: shown.waiting.length,
          things: things(shown.waiting, NAMED_IN_LINE),
        });
  return {
    /** "A day pack". */
    name,
    /** "A flap and a front pocket: enough for a day out." */
    about: (pack: Pack) => t(`pack.about.${pack.kind}`),
    /** "At 7 days a lamp is hung on it."; null for the last pack. */
    next: (pack: Pack) =>
      pack.next === null
        ? null
        : t(`pack.next.${String(pack.level + 1) as Coming}`, {
            days: pack.next,
          }),
    /** "6 days on the trail". */
    days: (shown: PackShown) => t("days", { days: shown.days }),
    heard,
    /**
     * The page's calm line: "After some days away, the lamp is waiting at home. A
     * game today starts putting things back."; null when nothing went.
     */
    waiting: (shown: PackShown) =>
      shown.waiting.length === 0
        ? null
        : `${t("away.long", {
            count: shown.waiting.length,
            things: things(shown.waiting, NAMED_ON_PAGE),
          })} ${t("away.back")}`,
    /** The same, shortened for a line: one piece named, and what a game today does. */
    waitingLine: (shown: PackShown) => {
      const short = waitingShort(shown);
      return short === null ? null : `${short} ${t("away.back")}`;
    },
    /** What a screen reader hears of Today's pack: its days, and what is at home. */
    pill: (shown: PackShown) => {
      const short = waitingShort(shown);
      return short === null ? heard(shown) : `${heard(shown)}. ${short}`;
    },
    /** What a screen reader hears of one pack of the ladder. */
    said: (level: PackLevel, how: "reached" | "now" | "coming" | "best") =>
      t(`pack.said.${how}`, {
        name: name(packAt(level)),
        days: PACKS[level - 1].from,
      }),
  };
}
