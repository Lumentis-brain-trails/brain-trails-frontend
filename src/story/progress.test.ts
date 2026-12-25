// Copied from brain-trails-app/src/story/progress.test.ts by `npm run story`: the app is the source.
// Never edited here.
import { describe, expect, it } from "vitest";
import { storyFor } from "./index";
import {
  PACE,
  notebookPages,
  pagesTurned,
  positionAt,
  progressOf,
  stretchPages,
  tasksFor,
} from "./progress";
import type { Story, Unlock } from "./types";
import { placeOf, STRETCHES } from "./valley";

const frank = storyFor("frank", "en");
const ROME = "Europe/Rome";
const CATALOGUE = [
  "attraversamento",
  "banco-del-mercato",
  "cucina",
  "montaggio",
  "pranzo",
  "rotonda-amici",
];

/** A moment on Rome's winter clock: 7 December 2026 is a Monday. */
const rome = (day: string, time = "10:00") => `${day}T${time}:00+01:00`;

/**
 * `n` sessions that each turn a page: Monday, Wednesday and Friday at ten, from
 * Monday 5 January 2026 (Rome's winter and summer clocks both keep ten in the morning
 * on its own day in UTC).
 */
function walks(n: number): string[] {
  const start = Date.UTC(2026, 0, 5, 9);
  return Array.from({ length: n }, (_, i) => {
    const day = Math.floor(i / 3) * 7 + [0, 2, 4][i % 3];
    return new Date(start + day * 86_400_000).toISOString();
  });
}

/** The moment after the last of `n` walks, on a day nothing was played yet. */
function after(n: number): Date {
  const sessions = walks(n + 1);
  return new Date(sessions[n]);
}

const at = (n: number, extra: Partial<Parameters<typeof progressOf>[1]> = {}) =>
  progressOf(frank, {
    finished: walks(n),
    timeZone: ROME,
    now: after(n),
    catalogue: CATALOGUE,
    ...extra,
  });

const said = (unlocks: Unlock[]): string[] =>
  unlocks.map((unlock) =>
    unlock.kind === "game"
      ? `game ${unlock.slug}`
      : unlock.kind === "character"
        ? `character ${unlock.who}`
        : unlock.kind === "notebook"
          ? `notebook ${unlock.number}`
          : `map ${unlock.trail}`
  );

describe("pages turned, within the limits", () => {
  const cases: {
    name: string;
    finished: (string | number | Date)[];
    zone?: string;
    pages: number;
  }[] = [
    { name: "nothing finished", finished: [], pages: 0 },
    { name: "one session", finished: [rome("2026-12-07")], pages: 1 },
    {
      name: "two sessions in a day turn one page",
      finished: [rome("2026-12-07", "09:00"), rome("2026-12-07", "18:00")],
      pages: 1,
    },
    {
      name: "the program's week: Monday, Wednesday, Friday",
      finished: [rome("2026-12-07"), rome("2026-12-09"), rome("2026-12-11")],
      pages: 3,
    },
    {
      name: "five days in a week turn four pages",
      finished: ["07", "08", "09", "10", "11"].map((d) => rome(`2026-12-${d}`)),
      pages: 4,
    },
    {
      name: "seven days in a week turn four, and the next Monday a fifth",
      finished: ["07", "08", "09", "10", "11", "12", "13", "14"].map((d) =>
        rome(`2026-12-${d}`)
      ),
      pages: 5,
    },
    {
      name: "Sunday night and Monday morning are two days and two weeks",
      finished: [
        ...["07", "08", "09"].map((d) => rome(`2026-12-${d}`)),
        rome("2026-12-13", "23:30"),
        rome("2026-12-14", "00:30"),
      ],
      pages: 5,
    },
    {
      name: "a full week leaves Sunday night without a page, and Monday has one",
      finished: [
        ...["07", "08", "09", "10"].map((d) => rome(`2026-12-${d}`)),
        rome("2026-12-13", "23:30"),
        rome("2026-12-14", "00:30"),
      ],
      pages: 5,
    },
    {
      name: "an hour apart across midnight UTC: two days in UTC",
      finished: ["2026-12-07T23:30:00Z", "2026-12-08T00:30:00Z"],
      zone: "UTC",
      pages: 2,
    },
    {
      name: "the same two moments are one evening in Toronto",
      finished: ["2026-12-07T23:30:00Z", "2026-12-08T00:30:00Z"],
      zone: "America/Toronto",
      pages: 1,
    },
    {
      name: "and one morning in Tokyo",
      finished: ["2026-12-07T23:30:00Z", "2026-12-08T00:30:00Z"],
      zone: "Asia/Tokyo",
      pages: 1,
    },
    {
      name: "a full week, then Sunday 23:30 UTC: still Sunday in UTC",
      finished: [
        ...["07", "08", "09", "10"].map((d) => `2026-12-${d}T10:00:00Z`),
        "2026-12-13T23:30:00Z",
      ],
      zone: "UTC",
      pages: 4,
    },
    {
      name: "the same moment is already Monday in Rome: a new week",
      finished: [
        ...["07", "08", "09", "10"].map((d) => `2026-12-${d}T10:00:00Z`),
        "2026-12-13T23:30:00Z",
      ],
      pages: 5,
    },
    {
      name: "the day the clocks go forward is still one day",
      finished: ["2026-03-29T00:30:00+01:00", "2026-03-29T23:30:00+02:00"],
      pages: 1,
    },
    {
      name: "what is not a time is left out, in any order, as text, date or number",
      finished: [
        "not a time",
        new Date(rome("2026-12-09")),
        Date.parse(rome("2026-12-07")),
        "",
        rome("2026-12-08"),
      ],
      pages: 3,
    },
    {
      name: "a zone the engine does not know counts UTC's days",
      finished: ["2026-12-07T23:30:00Z", "2026-12-08T00:30:00Z"],
      zone: "Valley/Frank",
      pages: 2,
    },
  ];

  it.each(cases)("$name", ({ finished, zone, pages }) => {
    expect(pagesTurned(finished, zone ?? ROME).pages).toBe(pages);
  });

  it("says the day each page was turned, in the person's zone", () => {
    const turns = pagesTurned(
      [rome("2026-12-07"), rome("2026-12-07", "20:00"), rome("2026-12-09", "23:50")],
      ROME
    );
    expect(turns.days).toEqual(["2026-12-07", "2026-12-09"]);
    expect(turns.lastSessionDay).toBe("2026-12-09");
  });

  it("follows the limits it is given", () => {
    const week = ["07", "08", "09", "10", "11"].map((d) => rome(`2026-12-${d}`));
    const twice = [rome("2026-12-07", "09:00"), rome("2026-12-07", "18:00")];
    expect(pagesTurned(week, ROME, { ...PACE, pagesPerWeek: 3 }).pages).toBe(3);
    expect(pagesTurned(twice, ROME, { ...PACE, pagesPerDay: 2 }).pages).toBe(2);
    expect(PACE).toEqual({ pagesPerDay: 1, pagesPerWeek: 4, bramblesAfterDays: 7 });
  });
});

describe("whether a session now turns a page", () => {
  const cases: {
    name: string;
    finished: string[];
    now: string;
    turnsPage: boolean;
    waitsFor: "tomorrow" | "monday" | null;
    opensOn: string | null;
  }[] = [
    {
      name: "nothing played yet",
      finished: [],
      now: rome("2026-12-07"),
      turnsPage: true,
      waitsFor: null,
      opensOn: null,
    },
    {
      name: "today's page is turned: tomorrow's is waiting",
      finished: [rome("2026-12-07", "09:00")],
      now: rome("2026-12-07", "15:00"),
      turnsPage: false,
      waitsFor: "tomorrow",
      opensOn: "2026-12-08",
    },
    {
      name: "the day after, the page is open",
      finished: [rome("2026-12-07", "09:00")],
      now: rome("2026-12-08", "00:05"),
      turnsPage: true,
      waitsFor: null,
      opensOn: null,
    },
    {
      name: "four pages by Thursday: on Friday the story waits for Monday",
      finished: ["07", "08", "09", "10"].map((d) => rome(`2026-12-${d}`)),
      now: rome("2026-12-11"),
      turnsPage: false,
      waitsFor: "monday",
      opensOn: "2026-12-14",
    },
    {
      name: "the fourth page turned today: Monday, not tomorrow",
      finished: ["07", "08", "09", "10"].map((d) => rome(`2026-12-${d}`)),
      now: rome("2026-12-10", "18:00"),
      turnsPage: false,
      waitsFor: "monday",
      opensOn: "2026-12-14",
    },
    {
      name: "a page turned on Sunday: tomorrow is Monday",
      finished: [rome("2026-12-13")],
      now: rome("2026-12-13", "20:00"),
      turnsPage: false,
      waitsFor: "tomorrow",
      opensOn: "2026-12-14",
    },
    {
      name: "a full week, and Monday has come",
      finished: ["07", "08", "09", "10"].map((d) => rome(`2026-12-${d}`)),
      now: rome("2026-12-14", "08:00"),
      turnsPage: true,
      waitsFor: null,
      opensOn: null,
    },
    {
      name: "a week that ends the year opens on the new year's Monday",
      finished: ["28", "29", "30", "31"].map((d) => rome(`2026-12-${d}`)),
      now: rome("2027-01-02"),
      turnsPage: false,
      waitsFor: "monday",
      opensOn: "2027-01-04",
    },
    {
      name: "a device clock two days ahead believes its own day",
      finished: [rome("2026-12-07")],
      now: rome("2026-12-09", "10:30"),
      turnsPage: true,
      waitsFor: null,
      opensOn: null,
    },
    {
      name: "a device clock a day behind is brought up to the last session",
      finished: [rome("2026-12-08", "09:00")],
      now: rome("2026-12-07", "09:00"),
      turnsPage: false,
      waitsFor: "tomorrow",
      opensOn: "2026-12-09",
    },
  ];

  it.each(cases)("$name", ({ finished, now, turnsPage, waitsFor, opensOn }) => {
    const { pace, opens, opensNow } = progressOf(frank, {
      finished,
      timeZone: ROME,
      now: new Date(now),
    });
    expect({
      turnsPage: pace.turnsPage,
      waitsFor: pace.waitsFor,
      opensOn: pace.opensOn,
    }).toEqual({ turnsPage, waitsFor, opensOn });
    expect(opensNow).toEqual(turnsPage ? opens : []);
  });

  it("counts today by the person's zone, not the device's", () => {
    const finished = ["2026-12-08T03:30:00Z"];
    const now = new Date("2026-12-08T06:00:00Z");
    const toronto = progressOf(frank, { finished, timeZone: "America/Toronto", now });
    expect(toronto.pace.today).toBe("2026-12-08");
    expect(toronto.pace.turnsPage).toBe(true);
    const rome = progressOf(frank, { finished, timeZone: ROME, now });
    expect(rome.pace).toMatchObject({ turnsPage: false, opensOn: "2026-12-09" });
  });

  it("a second session the same day keeps the page and the place", () => {
    const once = progressOf(frank, {
      finished: [rome("2026-12-07", "09:00")],
      timeZone: ROME,
      now: new Date(rome("2026-12-07", "19:00")),
    });
    const twice = progressOf(frank, {
      finished: [rome("2026-12-07", "09:00"), rome("2026-12-07", "18:00")],
      timeZone: ROME,
      now: new Date(rome("2026-12-07", "19:00")),
    });
    expect(twice).toEqual(once);
    expect(twice.pagesTurned).toBe(1);
    expect(twice.turnedToday?.content?.place).toBe("The station");
    expect(twice.here.content?.place).toBe("The market");
    expect(twice.trail.today).toBeNull();
    expect(twice.trail.trodden).toEqual(["trail-frank-paolo-1"]);
  });
});

describe("a long pause", () => {
  const cases: {
    name: string;
    now: string;
    daysAway: number | null;
    brambles: boolean;
  }[] = [
    {
      name: "the same day",
      now: rome("2026-12-09", "20:00"),
      daysAway: 0,
      brambles: false,
    },
    { name: "the weekend", now: rome("2026-12-12"), daysAway: 3, brambles: false },
    { name: "six days", now: rome("2026-12-15"), daysAway: 6, brambles: false },
    { name: "a week", now: rome("2026-12-16"), daysAway: 7, brambles: true },
    { name: "three months", now: rome("2027-03-10"), daysAway: 91, brambles: true },
  ];

  it.each(cases)("$name away", ({ now, daysAway, brambles }) => {
    const progress = progressOf(frank, {
      finished: [rome("2026-12-07"), rome("2026-12-09")],
      timeZone: ROME,
      now: new Date(now),
    });
    expect(progress.pause).toEqual({ daysAway, brambles });
    // nothing is lost: the pages, the trail and the place are as they were
    expect(progress.pagesTurned).toBe(2);
    expect(progress.trail.trodden).toEqual([
      "trail-frank-paolo-1",
      "trail-frank-paolo-2",
    ]);
    expect(progress.here.page).toBe(3);
  });

  it("is no pause before the first session", () => {
    const progress = progressOf(frank, { finished: [], timeZone: ROME, now: new Date() });
    expect(progress.pause).toEqual({ daysAway: null, brambles: false });
  });

  it("opens the page as soon as the person is back", () => {
    const progress = progressOf(frank, {
      finished: [rome("2026-12-07")],
      timeZone: ROME,
      now: new Date(rome("2027-03-10")),
    });
    expect(progress.pace.turnsPage).toBe(true);
    expect(progress.trail.today).toBe("trail-frank-paolo-2");
  });
});

describe("where the person is", () => {
  const cases: {
    turned: number;
    name: string;
    notebook: number;
    pageInNotebook: number;
    telling: "told" | "outlined" | "open";
    last: boolean;
    stretch: string | null;
    trodden: number;
    unmarked: number;
    joined: string[];
    open: string[];
    opens: string[];
  }[] = [
    {
      turned: 0,
      name: "the first day",
      notebook: 1,
      pageInNotebook: 1,
      telling: "told",
      last: false,
      stretch: "trail-frank-paolo-1",
      trodden: 0,
      unmarked: 11,
      joined: ["frank", "marta"],
      open: ["attraversamento", "banco-del-mercato", "cucina"],
      opens: [],
    },
    {
      turned: 3,
      name: "the page whose turning opens a game",
      notebook: 1,
      pageInNotebook: 4,
      telling: "told",
      last: false,
      stretch: "trail-frank-paolo-4",
      trodden: 3,
      unmarked: 8,
      joined: ["frank", "marta"],
      open: ["attraversamento", "banco-del-mercato", "cucina"],
      opens: ["game rotonda-amici"],
    },
    {
      turned: 4,
      name: "the page the roundabout is first played at",
      notebook: 1,
      pageInNotebook: 5,
      telling: "told",
      last: false,
      stretch: "trail-frank-paolo-5",
      trodden: 4,
      unmarked: 7,
      joined: ["frank", "marta"],
      open: ["attraversamento", "banco-del-mercato", "cucina", "rotonda-amici"],
      opens: [],
    },
    {
      turned: 7,
      name: "the lunch is open, the assembly is next",
      notebook: 1,
      pageInNotebook: 8,
      telling: "told",
      last: false,
      stretch: "trail-frank-paolo-8",
      trodden: 7,
      unmarked: 4,
      joined: ["frank", "marta"],
      open: ["attraversamento", "banco-del-mercato", "cucina", "pranzo", "rotonda-amici"],
      opens: ["game montaggio"],
    },
    {
      turned: 11,
      name: "the notebook's twelfth page",
      notebook: 1,
      pageInNotebook: 12,
      telling: "told",
      last: true,
      stretch: "trail-frank-paolo-12",
      trodden: 11,
      unmarked: 0,
      joined: ["frank", "marta"],
      open: CATALOGUE,
      opens: ["notebook 2", "map trail-paolo-maria", "character paolo"],
    },
    {
      turned: 12,
      name: "the first page of the next notebook",
      notebook: 2,
      pageInNotebook: 1,
      telling: "outlined",
      last: false,
      stretch: "trail-paolo-maria-1",
      trodden: 12,
      unmarked: 11,
      joined: ["frank", "marta", "paolo"],
      open: CATALOGUE,
      opens: [],
    },
    {
      turned: 47,
      name: "the last page of the fourth notebook",
      notebook: 4,
      pageInNotebook: 12,
      telling: "outlined",
      last: true,
      stretch: "trail-rosa-laura-12",
      trodden: 47,
      unmarked: 0,
      joined: ["frank", "marta", "paolo", "maria", "rosa"],
      open: CATALOGUE,
      opens: ["notebook 5", "map trail-maria-village", "character laura"],
    },
    {
      turned: 95,
      name: "the last stretch of the last trail",
      notebook: 8,
      pageInNotebook: 12,
      telling: "outlined",
      last: true,
      stretch: "trail-village-frank-12",
      trodden: 95,
      unmarked: 0,
      joined: ["frank", "marta", "paolo", "maria", "rosa", "laura"],
      open: CATALOGUE,
      opens: ["notebook 9"],
    },
    {
      turned: 96,
      name: "the valley all walked: the ninth notebook",
      notebook: 9,
      pageInNotebook: 1,
      telling: "outlined",
      last: false,
      stretch: null,
      trodden: 96,
      unmarked: 0,
      joined: ["frank", "marta", "paolo", "maria", "rosa", "laura"],
      open: CATALOGUE,
      opens: [],
    },
    {
      turned: 1000,
      name: "far beyond anything written",
      notebook: 84,
      pageInNotebook: 5,
      telling: "open",
      last: false,
      stretch: null,
      trodden: 96,
      unmarked: 0,
      joined: ["frank", "marta", "paolo", "maria", "rosa", "laura"],
      open: CATALOGUE,
      opens: [],
    },
  ];

  it.each(cases)("$turned pages turned: $name", (expected) => {
    const progress = at(expected.turned);
    expect(progress.pagesTurned).toBe(expected.turned);
    expect(progress.here.page).toBe(expected.turned + 1);
    expect({
      notebook: progress.here.notebook,
      pageInNotebook: progress.here.pageInNotebook,
      telling: progress.here.telling,
      last: progress.here.lastOfNotebook,
      stretch: progress.here.stretch,
    }).toEqual({
      notebook: expected.notebook,
      pageInNotebook: expected.pageInNotebook,
      telling: expected.telling,
      last: expected.last,
      stretch: expected.stretch,
    });
    expect(progress.trail.trodden).toHaveLength(expected.trodden);
    expect(progress.trail.unmarked).toHaveLength(expected.unmarked);
    expect(progress.trail.today).toBe(expected.stretch);
    expect(progress.trail.stretches).toHaveLength(96);
    expect(progress.joined).toEqual(expected.joined);
    expect(progress.games.open).toEqual(expected.open);
    expect(said(progress.opens)).toEqual(expected.opens);
    expect(progress.continues).toBe(expected.telling !== "told");
    expect(progress.allWalked).toBe(expected.turned >= 96);
    expect(progress.turnedToday).toBeNull();
    expect(progress.pace.turnsPage).toBe(true);
  });

  it("draws the first day from the story alone", () => {
    const progress = at(0);
    expect(progress.here.content).toMatchObject({
      place: "The station",
      year: 1955,
      stretch: { from: "The front door", to: "The trough" },
      walkers: ["frank"],
    });
    expect(progress.here.book?.title).toBe("In the valley");
    expect(progress.walkers).toEqual(["frank"]);
    expect(progress.trail.walkerAt).toEqual(placeOf("frank").at);
    expect(progress.trail.reached).toEqual(["frank"]);
    expect(said(progress.newHere)).toEqual([
      "notebook 1",
      "map trail-frank-paolo",
      "character frank",
      "character marta",
      "game attraversamento",
      "game banco-del-mercato",
      "game cucina",
      "game orologio",
    ]);
    expect(progress.games.waiting).toEqual([
      { slug: "montaggio", atPage: 9 },
      { slug: "pranzo", atPage: 8 },
      { slug: "rotonda-amici", atPage: 5 },
    ]);
    // every trail but the first notebook's is not drawn yet
    expect(progress.trail.stretches.filter((s) => s.state === "hidden")).toHaveLength(84);
  });

  it("stands where the trodden trail ends", () => {
    const stretch = (id: string) => STRETCHES.find((s) => s.id === id)?.points ?? [];
    const five = stretch("trail-frank-paolo-5");
    expect(at(5).trail.walkerAt).toEqual(five[five.length - 1]);
    expect(at(12).trail.walkerAt).toEqual(placeOf("paolo").at);
    expect(at(12).trail.reached).toEqual(["frank", "paolo"]);
    expect(at(24).trail.walkerAt).toEqual(placeOf("maria").at);
    expect(at(96).trail.walkerAt).toEqual(placeOf("frank").at);
    expect(at(1000).trail.walkerAt).toEqual(placeOf("frank").at);
    expect(at(96).trail.reached).toEqual([
      "frank",
      "paolo",
      "maria",
      "rosa",
      "laura",
      "village",
      "pass",
    ]);
  });

  it("meets Paolo on the twelfth page, and he joins from the thirteenth", () => {
    expect(at(11).here.content?.meets).toBe("paolo");
    expect(at(11).joined).not.toContain("paolo");
    expect(said(at(12).newHere)).toEqual([
      "notebook 2",
      "map trail-paolo-maria",
      "character paolo",
    ]);
  });

  it("shows a game the table does not know, and keeps one already played", () => {
    const first = at(0, {
      catalogue: [...CATALOGUE, "a-new-game"],
      played: ["montaggio"],
    });
    expect(first.games.open).toEqual([
      "attraversamento",
      "banco-del-mercato",
      "cucina",
      "montaggio",
      "a-new-game",
    ]);
    expect(at(0, { catalogue: undefined }).games).toEqual({ open: [], waiting: [] });
  });

  it("answers for any page, and never below the first", () => {
    for (const page of [-5, 0, 1, 12, 13, 96, 97, 100_000, 2.7]) {
      const position = positionAt(frank, page);
      expect(position.page).toBeGreaterThanOrEqual(1);
      expect(position.pageInNotebook).toBeGreaterThanOrEqual(1);
      expect(position.pageInNotebook).toBeLessThanOrEqual(12);
    }
    expect(positionAt(frank, 0).page).toBe(1);
    expect(positionAt(frank, 2.7).page).toBe(2);
  });

  it("treads the valley's stretches at the pages the valley says, in Frank's story", () => {
    const pages = stretchPages(frank);
    expect(pages.size).toBe(96);
    for (const stretch of STRETCHES) expect(pages.get(stretch.id)).toBe(stretch.page);
  });
});

describe("what the Path page and Today's card are drawn from", () => {
  const states = (views: { state: string }[]) =>
    views.map((view) => view.state[0]).join("");

  it("shows the notebook's twelve pages: coloured, today's, in pencil", () => {
    expect(states(at(0).pages)).toBe("tppppppppppp");
    expect(states(at(4).pages)).toBe("cccctppppppp");
    expect(states(at(11).pages)).toBe("ccccccccccct");
    // the next notebook starts in pencil, its first page waiting
    expect(states(at(12).pages)).toBe("tppppppppppp");
    expect(at(12).pages[0]).toEqual({
      page: 13,
      number: 1,
      state: "today",
      content: null,
    });
    expect(at(4).pages.map((view) => view.content?.place)).toEqual(
      frank.notebooks[0].pages?.map((page) => page.place)
    );
  });

  it("keeps an earlier notebook in colour, and one far ahead in pencil", () => {
    expect(states(notebookPages(frank, 1, 30, true))).toBe("cccccccccccc");
    expect(states(notebookPages(frank, 3, 30, true))).toBe("cccccctppppp");
    expect(states(notebookPages(frank, 5, 30, true))).toBe("pppppppppppp");
    expect(notebookPages(frank, 200, 30, true)).toHaveLength(12);
  });

  it("draws Today from the page still to walk, with its three tasks and why", () => {
    const { today, here } = at(4);
    expect(today).toEqual({ position: here, done: false });
    expect(today.position.content).toMatchObject({
      hint: "Today we colour the roundabout. A bicycle comes into it.",
      stretch: { from: "The gate of the wood", to: "The round clearing" },
    });
    const tasks = today.position.content?.tasks ?? [];
    expect(tasks.map((task) => task.slug)).toEqual([
      "rotonda-amici",
      "banco-del-mercato",
      "cucina",
    ]);
    for (const task of tasks) expect(task.reason.length).toBeGreaterThan(20);
  });

  it("draws Today from the page just turned, as done, with no stretch left for today", () => {
    const finished = walks(5);
    const progress = progressOf(frank, {
      finished,
      timeZone: ROME,
      now: new Date(Date.parse(finished[4]) + 3_600_000),
    });
    expect(progress.today.done).toBe(true);
    expect(progress.today.position.content?.place).toBe("The roundabout");
    expect(progress.here.content?.place).toBe("The cows’ road");
    expect(states(progress.pages)).toBe("cccccppppppp");
    expect(progress.trail.today).toBeNull();
    expect(progress.pace.waitsFor).toBe("tomorrow");
  });

  it("when the week's pages are turned, shows the next one waiting in pencil", () => {
    const progress = progressOf(frank, {
      finished: ["07", "08", "09", "10"].map((d) => rome(`2026-12-${d}`)),
      timeZone: ROME,
      now: new Date(rome("2026-12-12")),
    });
    expect(progress.today).toEqual({ position: progress.here, done: false });
    expect(states(progress.pages)).toBe("ccccpppppppp");
    expect(progress.trail.today).toBeNull();
    expect(progress.trail.unmarked[0]).toBe("trail-frank-paolo-5");
    expect(progress.pace).toMatchObject({ waitsFor: "monday", opensOn: "2026-12-14" });
    // the game that page opens is open all the same: an unlock follows the pages turned
    expect(progress.newHere.map((unlock) => unlock.kind)).toEqual(["game"]);
  });
});

describe("another companion on the same valley", () => {
  /** The bones of a story that starts at Maria's and walks the water trail upstream. */
  const maria: Story = {
    ...frank,
    companion: "maria",
    home: "maria",
    notebooks: [
      {
        id: "maria-1",
        number: 1,
        title: "",
        years: "",
        trail: "trail-paolo-maria",
        reversed: true,
        to: "paolo",
        reaches: "paolo",
        outline: ["", "", ""],
      },
    ],
  };
  const walk = (n: number) =>
    progressOf(maria, { finished: walks(n), timeZone: ROME, now: after(n) });

  it("walks a trail backwards from her own house", () => {
    expect(walk(0).here.stretch).toBe("trail-paolo-maria-12");
    expect(walk(0).trail.walkerAt).toEqual(placeOf("maria").at);
    expect(walk(11).here.stretch).toBe("trail-paolo-maria-1");
    expect(walk(12).trail.walkerAt).toEqual(placeOf("paolo").at);
    expect(walk(12).trail.reached).toEqual(["maria", "paolo"]);
    expect(walk(12).joined).toEqual(["maria", "marta", "paolo"]);
  });

  it("stands at the near end of a stretch walked backwards", () => {
    const three = STRETCHES.find((s) => s.id === "trail-paolo-maria-10")?.points ?? [];
    expect(walk(3).trail.walkerAt).toEqual(three[0]);
    expect(walk(3).trail.trodden).toEqual([
      "trail-paolo-maria-10",
      "trail-paolo-maria-11",
      "trail-paolo-maria-12",
    ]);
  });

  it("hides the trails her story has not opened, and goes on when it runs out", () => {
    expect(walk(0).trail.stretches.filter((s) => s.state === "hidden")).toHaveLength(84);
    const beyond = walk(40);
    expect(beyond.here.telling).toBe("open");
    expect(beyond.continues).toBe(true);
    expect(beyond.allWalked).toBe(true);
    expect(beyond.trail.walkerAt).toEqual(placeOf("paolo").at);
  });
});

describe("the reasons of a session's games", () => {
  const page = frank.notebooks[0].pages?.[0] ?? null;

  it("gives the page's reason, then the story's, then none", () => {
    const tasks = tasksFor(frank, page, ["cucina", "montaggio", "a-new-game"]);
    expect(tasks[0].reason).toMatch(/telephone/);
    expect(tasks[1].reason).toBe(frank.tasks.montaggio);
    expect(tasks[2]).toEqual({ slug: "a-new-game", reason: null });
  });

  it("has the story's reason where there is no page", () => {
    expect(tasksFor(frank, null, ["pranzo"])).toEqual([
      { slug: "pranzo", reason: frank.tasks.pranzo },
    ]);
  });
});
