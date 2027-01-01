/**
 * What the two landscapes and the moment never say (plan V6, guide 04 §5 and 05).
 *
 * The carer's map shows where a person was and what was measured there; the island and
 * Frank speak to the person. None of them judges: not a word of better or worse, of
 * normal or not, in either language. The words are looked for in every string of the
 * three namespaces, so a new sentence is checked the day it is written.
 */
import { describe, expect, test } from "vitest";
import en from "../../messages/en.json";
import it from "../../messages/it.json";

type Catalogue = { [key: string]: string | Catalogue };
const CATALOGUES = { en: en as Catalogue, it: it as Catalogue };

/** Judgement, wherever it is: the carer's page included. */
const JUDGEMENT = {
  en: /\b(?:better|best|worse\w*|worst)\b|\b(?:ab|sub)?normal\w*|\banomal\w*|\bpatholog\w*|\bdeficits?\b|\bimpair\w*|\bat risk\b|\bimprov\w*|\bdeteriorat\w*|\bdeclin\w*|\b(?:un)?healthy\b|\bhealth\b|\bpercentiles?\b|\bdiagnos\w*|\bdisease\w*|\bdementia\b|\b(?:too )?(?:poor|weak|good|bad)\b(?! minutes?)/i,
  it: /\b(?:meglio|peggio|ottim\w*|pessim\w*)\b|\bmiglior\w*|\bpeggior\w*|\b(?:a|sub)?normal\w*|\banormal\w*|\banomal\w*|\bpatolog\w*|\bdeficit\b|\bcompromess\w*|\ba rischio\b|\bdeterior\w*|\bdeclin\w*|\bsan[oaie]\b|\bsalute\b|\bpercentil\w*|\bdiagnos\w*|\bmalatti\w*|\bdemenz\w*|\b(?:scars|cattiv)[oaie]\b|(?<!minuti )\bbuon[oaie]\b/i,
} as const;

/** To the person, on top of that: nothing of what a headband measures, no scolding. */
const TO_THE_PERSON = {
  en: /\b(?:theta|beta|alpha|threshold|score|EEG|brain ?waves?|attention|distract\w*|concentrat\w*|focus\w*|tired|wrong|mistakes?|should|must|missing|unfortunately|sorry)\b/i,
  it: /\b(?:theta|beta|alfa|alpha|soglia|punteggi\w*|EEG|onde cerebrali|attenzione|distra\w*|concentra\w*|stanc\w*|sbagli\w*|error\w*|dovresti|manca\w*|purtroppo)\b/i,
} as const;

const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\uFE0F/u;

function flatten(node: Catalogue, prefix: string): [string, string][] {
  return Object.entries(node).flatMap(([key, value]) =>
    typeof value === "string"
      ? [[`${prefix}.${key}`, value] as [string, string]]
      : flatten(value, `${prefix}.${key}`)
  );
}

describe.each(["en", "it"] as const)("%s", (locale) => {
  const of = (...names: string[]) =>
    names.flatMap((ns) => flatten(CATALOGUES[locale][ns] as Catalogue, ns));
  const offending = (list: [string, string][], banned: RegExp) =>
    list.filter(([, text]) => banned.test(text));

  test("no judgement on the map, the island or the moment", () => {
    const all = of("technicalMap", "island", "moment");
    expect(all.length).toBeGreaterThan(80);
    expect(offending(all, JUDGEMENT[locale])).toEqual([]);
    expect(offending(all, EMOJI)).toEqual([]);
  });

  test("the person reads no measure and no reproach", () => {
    expect(offending(of("island", "moment"), TO_THE_PERSON[locale])).toEqual(
      []
    );
  });
});

test("the lists catch what they are for", () => {
  for (const word of [
    "better",
    "worse",
    "normal",
    "abnormal",
    "deficit",
    "improvement",
    "at risk",
    "a good place",
  ])
    expect(JUDGEMENT.en.test(`This is ${word}.`), word).toBe(true);
  for (const word of [
    "meglio",
    "peggiore",
    "normale",
    "anormale",
    "deficit",
    "miglioramento",
    "a rischio",
    "un buono stato",
  ])
    expect(JUDGEMENT.it.test(`Questo è ${word}.`), word).toBe(true);
  // the length of clean recording is a quantity, not a judgement
  expect(JUDGEMENT.en.test("120 good minutes")).toBe(false);
  expect(JUDGEMENT.it.test("120 minuti buoni")).toBe(false);
});
