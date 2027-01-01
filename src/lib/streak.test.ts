import { describe, expect, test } from "vitest";
import en from "../../messages/en.json";
import it from "../../messages/it.json";
import {
  AWAY_EMPTY,
  AWAY_STEP,
  PACKS,
  type PackLevel,
  type PackSent,
  backpackPage,
  levelOf,
  packAfter,
  packAt,
  packLine,
  packOf,
  packShown,
  packedFrom,
  piecesSaid,
  waitingAt,
} from "./streak";

/** A pack as the backend sends it. */
const sent = (
  days: number,
  level: number,
  more: Partial<PackSent> = {}
): PackSent => ({
  days,
  level,
  lost: 0,
  best: level,
  today: false,
  next: PACKS.find((pack) => pack.from > days)?.from ?? null,
  ...more,
});

describe("the eight packs", () => {
  test("at 1, 3, 5, 7, 10, 14, 21 and 30 days", () => {
    expect(PACKS.map((pack) => [pack.level, pack.from])).toEqual([
      [1, 1],
      [2, 3],
      [3, 5],
      [4, 7],
      [5, 10],
      [6, 14],
      [7, 21],
      [8, 30],
    ]);
  });

  test.each([
    // days, level, the pack, the days of the next
    [1, 1, "sack", 3],
    [2, 1, "sack", 3],
    [3, 2, "day", 5],
    [4, 2, "day", 5],
    [5, 3, "day", 7],
    [6, 3, "day", 7],
    [7, 4, "day", 10],
    [9, 4, "day", 10],
    [10, 5, "hiking", 14],
    [13, 5, "hiking", 14],
    [14, 6, "hiking", 21],
    [20, 6, "hiking", 21],
    [21, 7, "trekking", 30],
    [29, 7, "trekking", 30],
    [30, 8, "expedition", null],
    [31, 8, "expedition", null],
    [400, 8, "expedition", null],
  ] as const)(
    "%i days: pack %i, a %s pack, the next at %s",
    (days, level, kind, next) => {
      expect(packOf(days)).toMatchObject({ level, kind, next });
      expect(levelOf(days)).toBe(level);
    }
  );

  test("no days, no pack: never one for nought, or for what is not a count", () => {
    expect(packOf(0)).toBeNull();
    expect(packOf(-2)).toBeNull();
    expect(packOf(Number.NaN)).toBeNull();
    expect(packOf("6")).toBeNull();
    expect(packOf(undefined)).toBeNull();
    expect(levelOf(0)).toBe(0);
    // a part of a day is not a day
    expect(packOf(0.9)).toBeNull();
    expect(packOf(2.9)?.level).toBe(1);
  });

  test("each pack holds what the one before held, and one thing more", () => {
    expect(packAt(1).gear).toEqual([]);
    expect(packAt(2).gear).toEqual([]);
    expect(packAt(3).gear).toEqual(["bottle"]);
    expect(packAt(4).gear).toEqual(["bottle", "lamp"]);
    expect(packAt(5).gear).toEqual(["bottle", "lamp", "pole"]);
    expect(packAt(6).gear).toEqual(["bottle", "lamp", "pole", "shears", "saw"]);
    expect(packAt(7).gear).toEqual([
      "bottle",
      "lamp",
      "pole",
      "shears",
      "saw",
      "mat",
      "rope",
    ]);
    expect(packAt(8).gear).toEqual([
      "bottle",
      "lamp",
      "pole",
      "shears",
      "saw",
      "mat",
      "rope",
      "pennant",
      "tent",
    ]);
    for (let level = 2; level <= 8; level += 1) {
      const before = packAt((level - 1) as PackLevel).gear;
      expect(packAt(level as PackLevel).gear.slice(0, before.length)).toEqual(
        before
      );
    }
  });

  test("the days rise from one pack to the next, and each names its own", () => {
    for (let at = 1; at < PACKS.length; at += 1) {
      expect(PACKS[at].from).toBeGreaterThan(PACKS[at - 1].from);
      expect(PACKS[at].level).toBe(PACKS[at - 1].level + 1);
      expect(packAt(PACKS[at - 1].level).next).toBe(PACKS[at].from);
    }
    expect(PACKS[0].from).toBe(1);
  });
});

describe("the rule, as the test world keeps it (twin of the backend's)", () => {
  /** A day `n` days after a fixed one, as `YYYY-MM-DD`. */
  const d = (n: number) =>
    new Date(Date.parse("2026-11-02T00:00:00Z") + n * 86_400_000)
      .toISOString()
      .slice(0, 10);
  const played = (...offsets: number[]) => offsets.map(d);
  const running = (count: number) =>
    Array.from({ length: count }, (_, n) => d(n));
  /** (days, level, lost, best, today), as the backend's own test writes them. */
  const read = (days: string[], today: string) => {
    const pack = packedFrom(days, today);
    return [pack.days, pack.level, pack.lost, pack.best, pack.today];
  };

  test("the same numbers as the backend: 2 days a level, 12 days to empty", () => {
    expect(AWAY_STEP).toBe(2);
    expect(AWAY_EMPTY).toBe(12);
  });

  // the cases the backend pins (`tests/test_picture.py`), one for one
  test.each([
    ["nothing played: no pack", [], d(40), [0, 0, 0, 0, false]],
    ["six days running, played today", running(6), d(5), [6, 3, 0, 3, true]],
    [
      "today not yet played is not a day away",
      running(6),
      d(6),
      [6, 3, 0, 3, false],
    ],
    [
      "one day of rest takes nothing: the count goes on",
      played(0, 1, 2, 4, 5),
      d(5),
      [5, 3, 0, 3, true],
    ],
    [
      "two days away from 6: one level goes",
      running(6),
      d(8),
      [3, 2, 1, 3, false],
    ],
    ["four days away: two levels", running(6), d(10), [1, 1, 2, 3, false]],
    ["five away is still two", running(6), d(11), [1, 1, 2, 3, false]],
    [
      "six days away from level 3: empty",
      running(6),
      d(12),
      [0, 0, 3, 3, false],
    ],
    ["thirty days running: the tent", running(30), d(29), [30, 8, 0, 8, true]],
    ["thirty days then eleven away", running(30), d(41), [5, 3, 5, 8, false]],
    [
      "twelve away: empty, whatever there was",
      running(30),
      d(42),
      [0, 0, 8, 8, false],
    ],
    [
      "back after two away and playing: on from the lower level",
      played(0, 1, 2, 3, 4, 5, 8),
      d(8),
      [4, 2, 0, 3, true],
    ],
    [
      "Monday, Wednesday, Friday, then a weekend away",
      played(0, 2, 4),
      d(7),
      [1, 1, 1, 2, false],
    ],
    [
      "a clock ahead of the world: tomorrow is not a day played",
      played(0, 1, 2),
      d(1),
      [2, 1, 0, 1, true],
    ],
  ] as const)("%s", (_what, days, today, expected) => {
    expect(read([...days], today)).toEqual(expected);
  });

  test("the next level's days, as the answer carries them", () => {
    expect(packedFrom([], d(3)).next).toBe(1);
    expect(packedFrom(running(6), d(5)).next).toBe(7);
    // after two days away the next is the one that went
    expect(packedFrom(running(6), d(8)).next).toBe(5);
    expect(packedFrom(running(30), d(29)).next).toBeNull();
  });

  test("days away, counted from so many days", () => {
    expect(packAfter(6, 0)).toEqual({ days: 6, lost: 0 });
    expect(packAfter(6, 1)).toEqual({ days: 6, lost: 0 });
    expect(packAfter(6, 2)).toEqual({ days: 3, lost: 1 });
    expect(packAfter(6, 3)).toEqual({ days: 3, lost: 1 });
    expect(packAfter(6, 4)).toEqual({ days: 1, lost: 2 });
    expect(packAfter(6, 6)).toEqual({ days: 0, lost: 3 });
    expect(packAfter(30, 11)).toEqual({ days: 5, lost: 5 });
    expect(packAfter(30, 12)).toEqual({ days: 0, lost: 8 });
    expect(packAfter(0, 5)).toEqual({ days: 0, lost: 0 });
  });

  test("a day played twice is one day, and the order they come in is nothing", () => {
    expect(read([d(2), d(0), d(1), d(1)], d(2))).toEqual([3, 2, 0, 2, true]);
  });

  test("the days run across the end of a month", () => {
    expect(
      read(["2026-11-29", "2026-11-30", "2026-12-01"], "2026-12-01")
    ).toEqual([3, 2, 0, 2, true]);
  });
});

describe("which pack is drawn", () => {
  test("played today: in full colour, with its days", () => {
    expect(packShown(sent(6, 3, { today: true }))).toMatchObject({
      state: "full",
      days: 6,
      pack: { level: 3, next: 7 },
      waiting: [],
    });
    expect(packShown(sent(1, 1, { today: true }))).toMatchObject({
      state: "full",
      days: 1,
      pack: { level: 1 },
    });
  });

  test("today still open: the same pack, in outline", () => {
    expect(packShown(sent(6, 3))).toMatchObject({
      state: "outline",
      days: 6,
      pack: { level: 3 },
    });
    expect(packShown(sent(30, 8))).toMatchObject({
      state: "outline",
      pack: { level: 8, next: null },
    });
  });

  test("the level is the backend's, not one worked out from the days", () => {
    // not a pack the backend could send: its level is still what is drawn
    expect(packShown(sent(6, 5))).toMatchObject({
      days: 6,
      pack: { level: 5 },
    });
    expect(packShown(sent(40, 2))?.pack.level).toBe(2);
    // and never above the last
    expect(packShown(sent(40, 11))?.pack.level).toBe(8);
  });

  test("the next level's days are the backend's, ours when it sends none", () => {
    expect(packShown(sent(3, 2, { next: 5 }))?.pack.next).toBe(5);
    expect(packShown({ ...sent(3, 2), next: null })?.pack.next).toBe(5);
    // days it could not come at: ours
    expect(packShown(sent(3, 2, { next: 2 }))?.pack.next).toBe(5);
    // the last pack has none, whatever is sent
    expect(packShown(sent(30, 8, { next: 40 }))?.pack.next).toBeNull();
  });

  test("an empty pack: nothing at all, never an empty one and never a nought", () => {
    expect(packShown(sent(0, 0))).toBeNull();
    expect(packShown(sent(0, 0, { lost: 3, best: 3 }))).toBeNull();
    expect(packShown(sent(0, 0, { today: true }))).toBeNull();
    // not packs the backend could send, and still none for nought
    expect(packShown(sent(0, 3))).toBeNull();
    expect(packShown(sent(6, 0))).toBeNull();
  });

  test("a backend from before the pack, or a pack that is none: nothing", () => {
    expect(packShown(undefined)).toBeNull();
    expect(packShown(null)).toBeNull();
    expect(packShown({} as PackSent)).toBeNull();
    expect(packShown(sent(Number.NaN, 3))).toBeNull();
    expect(packShown(sent(-3, 2))).toBeNull();
    expect(
      packShown({ days: "6", level: "3" } as unknown as PackSent)
    ).toBeNull();
  });

  test("days are whole, and `today` must be said for the colours", () => {
    expect(packShown(sent(6.9, 3, { today: true }))).toMatchObject({
      state: "full",
      days: 6,
    });
    expect(packShown({ days: 4, level: 2 } as PackSent)).toMatchObject({
      state: "outline",
      days: 4,
      pack: { level: 2, next: 5 },
      waiting: [],
    });
  });
});

describe("what is waiting at home after days away", () => {
  test("one level: what that level had added", () => {
    // the day pack went back to a sack: the pack itself is what is at home
    expect(waitingAt(1, 1)).toEqual(["day"]);
    expect(waitingAt(2, 1)).toEqual(["bottle"]);
    expect(waitingAt(3, 1)).toEqual(["lamp"]);
    // a larger pack and what came with it
    expect(waitingAt(4, 1)).toEqual(["hiking", "pole"]);
    expect(waitingAt(5, 1)).toEqual(["shears", "saw"]);
    expect(waitingAt(6, 1)).toEqual(["trekking", "mat", "rope"]);
    expect(waitingAt(7, 1)).toEqual(["expedition", "pennant", "tent"]);
  });

  test("several levels: the largest pack once, then the gear as it comes back", () => {
    expect(waitingAt(1, 2)).toEqual(["day", "bottle"]);
    expect(waitingAt(2, 2)).toEqual(["bottle", "lamp"]);
    // thirty days, then eleven away
    expect(waitingAt(3, 5)).toEqual([
      "expedition",
      "lamp",
      "pole",
      "shears",
      "saw",
      "mat",
      "rope",
      "pennant",
      "tent",
    ]);
  });

  test("nothing went: nothing waits; and never more than there is", () => {
    expect(waitingAt(3, 0)).toEqual([]);
    expect(waitingAt(8, 0)).toEqual([]);
    expect(waitingAt(8, 3)).toEqual([]);
    expect(waitingAt(7, 5)).toEqual(["expedition", "pennant", "tent"]);
    expect(waitingAt(3, Number.NaN)).toEqual([]);
  });

  test("every level that can go leaves something to name", () => {
    for (let level = 1; level < 8; level += 1)
      for (let lost = 1; level + lost <= 8; lost += 1)
        expect(waitingAt(level as PackLevel, lost).length).toBeGreaterThan(0);
  });

  test("the pack as shown carries it, from the backend's `lost`", () => {
    expect(packShown(sent(3, 2, { lost: 1, best: 3 }))).toMatchObject({
      state: "outline",
      days: 3,
      pack: { level: 2, next: 5 },
      waiting: ["bottle"],
    });
    expect(packShown(sent(1, 1, { lost: 2, best: 3 }))?.waiting).toEqual([
      "day",
      "bottle",
    ]);
    expect(packShown(sent(6, 3, { today: true }))?.waiting).toEqual([]);
  });

  test("a sentence names a few pieces and counts the rest, never one alone", () => {
    const many = waitingAt(3, 5);
    expect(piecesSaid(["lamp"], 3)).toEqual({ named: ["lamp"], others: 0 });
    expect(piecesSaid(["hiking", "pole"], 1)).toEqual({
      named: ["hiking", "pole"],
      others: 0,
    });
    expect(piecesSaid(["trekking", "mat", "rope"], 1)).toEqual({
      named: ["trekking"],
      others: 2,
    });
    expect(piecesSaid(["trekking", "mat", "rope"], 3)).toEqual({
      named: ["trekking", "mat", "rope"],
      others: 0,
    });
    // four pieces and three named: the fourth is named too
    expect(piecesSaid(many.slice(0, 4), 3).others).toBe(0);
    expect(piecesSaid(many, 3)).toEqual({
      named: ["expedition", "lamp", "pole"],
      others: 6,
    });
    expect(piecesSaid([], 3)).toEqual({ named: [], others: 0 });
  });
});

describe("what is said on How it is going", () => {
  test("a pack: itself, as drawn", () => {
    expect(packLine(sent(6, 3))).toMatchObject({
      kind: "pack",
      shown: {
        state: "outline",
        days: 6,
        pack: { level: 3, kind: "day", next: 7 },
      },
    });
    expect(packLine(sent(3, 2, { lost: 1, best: 3 }))).toMatchObject({
      kind: "pack",
      shown: { waiting: ["bottle"] },
    });
  });

  test("none now and one before: what a game today begins", () => {
    expect(packLine(sent(0, 0, { lost: 3, best: 3 }))).toEqual({
      kind: "again",
    });
    expect(packLine(sent(0, 0, { lost: 1, best: 1 }))).toEqual({
      kind: "again",
    });
  });

  test("nothing yet, or no pack from the backend: nothing is said", () => {
    expect(packLine(sent(0, 0))).toBeNull();
    expect(packLine(undefined)).toBeNull();
    expect(packLine(null)).toBeNull();
    expect(packLine({} as PackSent)).toBeNull();
  });
});

describe("the page Your backpack", () => {
  test("the pack as it is now; the best only when it is above it", () => {
    expect(backpackPage(sent(6, 3))).toMatchObject({
      kind: "now",
      shown: { state: "outline", days: 6, pack: { level: 3, next: 7 } },
      best: null,
    });
    expect(backpackPage(sent(8, 4, { best: 6, today: true }))).toMatchObject({
      kind: "now",
      shown: { state: "full", pack: { level: 4 }, waiting: [] },
      best: 6,
    });
    expect(backpackPage(sent(30, 8, { today: true }))).toMatchObject({
      kind: "now",
      shown: { pack: { level: 8, next: null } },
      best: null,
    });
    // a best behind the pack (it cannot be) is not marked
    expect(backpackPage(sent(6, 3, { best: 1 }))).toMatchObject({ best: null });
  });

  test("after days away: the lower pack, what is waiting, and the best above it", () => {
    expect(backpackPage(sent(3, 2, { lost: 1, best: 3 }))).toMatchObject({
      kind: "now",
      shown: { days: 3, pack: { level: 2 }, waiting: ["bottle"] },
      best: 3,
    });
  });

  test("no pack now and one before: the best so far", () => {
    expect(backpackPage(sent(0, 0, { lost: 8, best: 8 }))).toMatchObject({
      kind: "best",
      pack: { level: 8, kind: "expedition" },
    });
    expect(backpackPage(sent(0, 0, { lost: 1, best: 1 }))).toMatchObject({
      kind: "best",
      pack: { level: 1 },
    });
  });

  test("nothing yet: the ladder, and the first to come", () => {
    expect(backpackPage(sent(0, 0))).toEqual({ kind: "first" });
  });

  test("a backend that sends no pack: no page", () => {
    expect(backpackPage(undefined)).toBeNull();
    expect(backpackPage(null)).toBeNull();
  });
});

describe("the backpack's words", () => {
  /**
   * Days away take things out, and that is said. What is never said is blame, or
   * that anything is gone for good: the pieces are waiting at home.
   */
  const BLAME =
    /lost|lose|broke|broken|miss|missed|fail|ended|over\b|gone|reset|only|empty|punish|perso|perdi|perdut|interrott|rott[ao]|mancat|saltat|fallit|finit|azzerat|solo\b|peccato|vuot|punit|colpa|daccapo/i;

  /** Every sentence under a key, however deep. */
  const sentences = (value: unknown): string[] =>
    typeof value === "string"
      ? [value]
      : Object.values(value as Record<string, unknown>).flatMap(sentences);

  /** The keys of a catalogue's part, however deep, as paths. */
  const paths = (value: unknown, at = ""): string[] =>
    typeof value === "string"
      ? [at]
      : Object.entries(value as Record<string, unknown>).flatMap(
          ([key, inner]) => paths(inner, at ? `${at}.${key}` : key)
        );

  test("never blame, in either language", () => {
    for (const words of [en.backpack, it.backpack])
      for (const sentence of sentences(words)) {
        expect(sentence).not.toMatch(BLAME);
        expect(sentence).not.toMatch(
          /start(ing)? over|you (did|have) not|non hai/i
        );
      }
  });

  test("the days are no longer said to be in a row: one day of rest keeps them", () => {
    for (const words of [en.backpack, it.backpack])
      for (const sentence of sentences(words))
        expect(sentence).not.toMatch(
          /in a row|di fila|up to yesterday|fino a ieri/i
        );
  });

  test("what the days away took is at home, and a game today brings it back", () => {
    expect(en.backpack.away.long).toMatch(/waiting at home/);
    expect(en.backpack.away.short).toMatch(/waiting at home/);
    expect(it.backpack.away.long).toMatch(/a casa/);
    expect(it.backpack.away.short).toMatch(/a casa/);
    for (const words of [en.backpack, it.backpack]) {
      // the things named, and a verb for one of them and for several
      for (const sentence of [words.away.long, words.away.short]) {
        expect(sentence).toMatch(
          /\{things\}\{count, plural, one \{.+\} other \{.+\}\}/
        );
      }
      // always more than one: a single piece left over is named (`piecesSaid`)
      expect(words.away.others).toContain("{count}");
    }
  });

  test("the rule is said with the rule's own numbers, never one of its own", () => {
    for (const words of [en.backpack.pack, it.backpack.pack]) {
      expect(words.rule).toContain("{step}");
      expect(words.rule).toContain("{limit}");
      expect(words.rule).not.toMatch(/\d/);
    }
  });

  test("the same sentences in both languages", () => {
    expect(paths(it.backpack)).toEqual(paths(en.backpack));
  });

  test("every pack has its name and what it is, every piece its words", () => {
    for (const words of [en.backpack.pack, it.backpack.pack]) {
      const kinds = [...new Set(PACKS.map((pack) => pack.kind))];
      expect(Object.keys(words.name)).toEqual(kinds);
      expect(Object.keys(words.about)).toEqual(kinds);
      expect(Object.keys(words.gear)).toEqual(packAt(8).gear);
      // what can wait at home: every pack but the sack, and every piece of gear
      expect(Object.keys(words.piece)).toEqual([
        ...kinds.filter((kind) => kind !== "sack"),
        ...packAt(8).gear,
      ]);
      // a sentence for each pack to come, and none carries a number of its own
      expect(Object.keys(words.next)).toEqual(
        PACKS.slice(1).map((p) => String(p.level))
      );
      for (const sentence of Object.values(words.next)) {
        expect(sentence).toContain("{days}");
        expect(sentence).not.toMatch(/\d/);
      }
    }
  });

  test("a level that goes alone and leaves one thing leaves one that is said as one", () => {
    // "the shears" could not stand before "is waiting": they never wait alone
    for (let level = 1; level < 8; level += 1) {
      const pieces = waitingAt(level as PackLevel, 1);
      if (pieces.length === 1)
        expect(["day", "bottle", "lamp"]).toContain(pieces[0]);
    }
  });
});
