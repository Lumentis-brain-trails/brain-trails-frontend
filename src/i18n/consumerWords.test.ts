/**
 * What the app never says to the person who trains (plan V6, guide 02).
 *
 * The app is for practice: it does not measure anybody, compare anybody or speak of
 * health, in any language. The names below are the namespaces an end user reads in the
 * glass look; add a namespace here when a screen moves to it.
 */
import { describe, expect, test } from "vitest";
import en from "../../messages/en.json";
import it from "../../messages/it.json";

type Catalogue = { [key: string]: string | Catalogue };

const CONSUMER = [
  "glass",
  "cast",
  "app",
  "training",
  "join",
  "mfa",
  "support",
  "story",
  "backpack",
  "statistics",
] as const;

/** Words of a report: not for these pages, whatever they would say. */
const REPORT = {
  en: /\b(?:ab)?normal(?:ly|ity)?\b|\banomal\w*|\bpatholog\w*|\bdeficits?\b|\bimpair\w*|\bat risk\b|\bimprov\w*|\bworse\w*|\bunhealthy\b|\bhealth\w*|\bpercentiles?\b|\bper ?cent\b|%|\bdiagnos\w*|\bdisease\w*|\bdementia\b|\bdeclin\w*/i,
  it: /\b(?:a|sub)?normal\w*|\banormal\w*|\banomal\w*|\bpatolog\w*|\bdeficit\b|\bcompromess\w*|\bcompromission\w*|\ba rischio\b|\bmiglior\w*|\bpeggior\w*|\bsan[oaie]\b|\bsalute\b|\bpercentil\w*|\bper ?cento\b|\bpercentual\w*|%|\bdiagnos\w*|\bmalatti\w*|\bdemenz\w*|\bdeclin\w*/i,
} as const;

/** What a character never says on top of that: a number, a comparison, a joke on forgetting. */
const SPOKEN = {
  en: /\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|hundred)\b|\b(?:better|best|faster|slower|than|score|points?|record|level)\b|\bforg[eo]t\w*|\bremember\w*|\bmemory\b/i,
  it: /\d|\b(?:due|tre|quattro|cinque|sei|sette|otto|nove|dieci|dodici|venti|cento)\b|\b(?:meglio|peggio|punteggi\w*|punti|record|livell\w*)\b|\bpiù \w+ (?:di|che)\b|\bdimentic\w*|\bscord\w*|\bricord\w*|\bmemoria\b/i,
} as const;

/** What the page of how it is going never says, on top of a report's words (V6-0007). */
const PICTURE = {
  en: /\bbetter\b|\bworse\w*|\bimprov\w*|\bdeclin\w*|\bscores?\b|\b(?:ab)?normal\w*|\b(?:un)?healthy\b|\bweak\w*|\bbelow\b|\bbehind\b/i,
  it: /\bmeglio\b|\bpeggio\b|\bmiglior\w*|\bpeggior\w*|\bdeclin\w*|\bpunteggi\w*|\b(?:a)?normal\w*|\bsan[oaie]\b|\bdebol\w*|\bsotto\b|\bindietro\b/i,
} as const;

const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\uFE0F/u;

function flatten(node: Catalogue, prefix: string): [string, string][] {
  return Object.entries(node).flatMap(([key, value]) =>
    typeof value === "string"
      ? [[`${prefix}.${key}`, value] as [string, string]]
      : flatten(value, `${prefix}.${key}`)
  );
}

const CATALOGUES = { en: en as Catalogue, it: it as Catalogue };

describe.each(["en", "it"] as const)("%s", (locale) => {
  const messages = CONSUMER.flatMap((ns) =>
    flatten(CATALOGUES[locale][ns] as Catalogue, ns)
  );
  const offending = (list: [string, string][], banned: RegExp) =>
    list.filter(([, text]) => banned.test(text));

  test("no word of a report", () => {
    expect(messages.length).toBeGreaterThan(100);
    expect(offending(messages, REPORT[locale])).toEqual([]);
  });

  test("no number, comparison or joke about forgetting is ever spoken", () => {
    const lines = messages.filter(([key]) => key.startsWith("cast.lines."));
    expect(offending(lines, SPOKEN[locale])).toEqual([]);
  });

  test("a word about how it is going never holds a number or a direction", () => {
    const states = messages.filter(([key]) =>
      /^app\.progress\.(?:state|intro|none|waiting)/.test(key)
    );
    expect(states.length).toBeGreaterThan(4);
    expect(offending(states, SPOKEN[locale])).toEqual([]);
  });

  test("the page of how it is going holds only good news: no better, worse, score or normal", () => {
    // backend decision V6-0007, "Words": the picture says "stronger", about a game
    const page = messages.filter(([key]) => key.startsWith("app.progress."));
    expect(page.length).toBeGreaterThan(8);
    expect(offending(page, PICTURE[locale])).toEqual([]);
  });

  test("no emoji", () => {
    const gallery = flatten(
      (CATALOGUES[locale].admin as Catalogue).gallery as Catalogue,
      "admin.gallery"
    );
    expect(offending([...messages, ...gallery], EMOJI)).toEqual([]);
  });
});

test("the lists catch what they are for", () => {
  for (const word of [
    "normal",
    "abnormal",
    "anomalous",
    "pathological",
    "deficit",
    "impaired",
    "at risk",
    "improvement",
    "worsening",
    "healthy",
    "percentile",
  ])
    expect(REPORT.en.test(`This is ${word}.`), word).toBe(true);
  for (const word of [
    "normale",
    "nella normalità",
    "anormale",
    "anomalo",
    "patologico",
    "deficit",
    "compromesso",
    "a rischio",
    "miglioramento",
    "peggioramento",
    "sano",
    "percentile",
  ])
    expect(REPORT.it.test(`Questo è ${word}.`), word).toBe(true);
  // and leave everyday words alone
  expect(REPORT.it.test("Paolo saluta. Oggi si riposa.")).toBe(false);
  expect(SPOKEN.it.test("Una tazza di qualcosa di caldo.")).toBe(false);
});
