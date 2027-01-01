/**
 * What the clinic's pages never say (plan V6, gaps L15 and L23, V6-0002).
 *
 * A carer reads numbers and what moved, never a judgement and never another person's
 * numbers. The same words are kept out of the statistical report by the backend; a page
 * that said more than the paper would be the report by another door.
 */
import { describe, expect, test } from "vitest";
import en from "../../messages/en.json";
import it from "../../messages/it.json";

type Catalogue = { [key: string]: string | Catalogue };

const PAGES = ["clinic", "therapy"] as const;

const BANNED = {
  en: /\b(?:ab|sub)?normal(?:ly|ity)?\b|\banomal\w*|\bpatholog\w*|\bdeficits?\b|\bimpair\w*|\bat risk\b|\bimprov\w*|\bworse\w*|\bbetter\b|\b(?:un)?healthy\b|\breference (?:value|range)s?\b|\bpercentiles?\b|\baverage\b|\bother people\b|\bdiagnos\w*|\bdementia\b|\bdeclin\w*/i,
  it: /\b(?:a|sub)?normal\w*|\banormal\w*|\banomal\w*|\bpatolog\w*|\bdeficit\b|\bcompromess\w*|\bcompromission\w*|\ba rischio\b|\bmiglior\w*|\bpeggior\w*|\bmeglio\b|\bpeggio\b|\bsan[oaie]\b|\bvalor[ei] di riferimento\b|\bpercentil\w*|\breferto\b|\breferti\b|\bmedi[ao]\b|\baltre persone\b|\bdiagnos\w*|\bdemenz\w*|\bdeclin\w*/i,
} as const;

function flatten(node: Catalogue, prefix: string): [string, string][] {
  return Object.entries(node).flatMap(([key, value]) =>
    typeof value === "string"
      ? [[`${prefix}.${key}`, value] as [string, string]]
      : flatten(value, `${prefix}.${key}`)
  );
}

describe.each([
  ["en", en as Catalogue],
  ["it", it as Catalogue],
] as const)("%s", (locale, catalogue) => {
  test("no judgement and no comparison with other people", () => {
    const messages = PAGES.flatMap((ns) =>
      flatten(catalogue[ns] as Catalogue, ns)
    );
    expect(messages.length).toBeGreaterThan(200);
    expect(messages.filter(([, text]) => BANNED[locale].test(text))).toEqual(
      []
    );
  });
});
