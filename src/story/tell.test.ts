// Copied from brain-trails-app/src/story/tell.test.ts by `npm run story`: the app is the source.
// Never edited here.
import { describe, expect, it } from "vitest";
/**
 * One text, five tellers (docs/STORY.md, "Whoever is followed"): whoever the
 * person follows lived the story, Frank stands where they stood, every word
 * agrees, and nothing the app counts or the backend sees has moved.
 */
import { NAME, WHO } from "@/components/cast/shapes";

import { markProblems, pairProblems, sentences, storyProblems } from "./check";
import { WRITTEN, storyFor } from "./index";
import { TELLERS, exchanged, placesFor, tellText } from "./tell";
import type { CompanionId, Story } from "./types";
import { PLACES } from "./valley";

const LOCALES = ["it", "en"] as const;
const WOMEN = WHO.filter((who) => TELLERS[who].woman);
const FRIENDS = WHO.filter((who) => who !== "frank");
const textAt = (story: Story, where: string): string => {
  const found = sentences(story).find((one) => one.where === where);
  if (!found) throw new Error(`no sentence at ${where}`);
  return found.text;
};

describe("the marks", () => {
  it("name the five as the cast does", () => {
    expect(Object.fromEntries(WHO.map((who) => [who, TELLERS[who].name]))).toEqual(NAME);
  });

  it("read a name, a word that agrees, and words of one's own", () => {
    const text = "{hero}, {hero:tornato|tornata}, e {maria}, {maria:solo|sola}. {child}";
    expect(tellText(text, "frank")).toBe("Frank, tornato, e Maria, sola. Franco");
    expect(tellText(text, "maria")).toBe("Maria, tornata, e Frank, solo. Maria");
    expect(tellText(text, "paolo")).toBe("Paolo, tornato, e Maria, sola. Paolo");
    const own = "{who:frank=uno|rosa=due|*=tre}";
    expect(WHO.map((who) => tellText(own, who)).sort()).toEqual(
      ["due", "tre", "tre", "tre", "uno"].sort()
    );
  });

  it("leave the person's own name to the screen, and refuse what they do not know", () => {
    expect(tellText("Grazie, {name}.", "laura")).toBe("Grazie, {name}.");
    for (const wrong of [
      "{marta}",
      "{hero:solo}",
      "{frank}",
      "{who:rosa=due}",
      "{child:a|b}",
    ])
      expect(() => tellText(wrong, "laura")).toThrow("does not know the mark");
  });

  it("are asked for by the check where a name or a word would not follow", () => {
    const spoilt = (memory: string): Story => {
      const [first, ...books] = WRITTEN.it.notebooks;
      const [page, ...pages] = first.pages ?? [];
      return {
        ...WRITTEN.it,
        notebooks: [{ ...first, pages: [{ ...page, memory }, ...pages] }, ...books],
      };
    };
    for (const locale of LOCALES) expect(markProblems(WRITTEN[locale])).toEqual([]);
    expect(markProblems(spoilt("Io e Paolo in piazza."))).not.toEqual([]);
    expect(markProblems(spoilt("Sono salito con il treno."))).not.toEqual([]);
    expect(markProblems(spoilt("Andavo da solo."))).not.toEqual([]);
    expect(markProblems(spoilt("{hero:Salito} con il treno."))).not.toEqual([]);
  });
});

describe("whoever is followed and Frank change places", () => {
  it("twice is as before, and nobody else moves", () => {
    for (const hero of WHO)
      for (const who of [...WHO, "marta"] as const) {
        expect(exchanged(exchanged(who, hero), hero)).toBe(who);
        if (who !== hero && who !== "frank") expect(exchanged(who, hero)).toBe(who);
      }
  });

  it("so do their houses, and the ground stays: the hero starts from the terrace", () => {
    expect(placesFor("frank")).toEqual(PLACES);
    for (const hero of FRIENDS) {
      const places = placesFor(hero);
      expect(places.map(({ id, at }) => ({ id, at }))).toEqual(
        PLACES.map(({ id, at }) => ({ id, at }))
      );
      expect(places.find((place) => place.id === "frank")?.who).toBe(hero);
      expect(places.find((place) => place.id === hero)?.who).toBe("frank");
      expect(places.find((place) => place.id === "frank")?.name.it).toContain(NAME[hero]);
      expect(places.find((place) => place.id === hero)?.name.en).toContain("Frank");
    }
  });

  it("moves no id, no trail, no page and no game: a person who changes keeps their pages", () => {
    const bones = (story: Story) =>
      story.notebooks.map((book) => ({
        id: book.id,
        trail: book.trail,
        to: book.to,
        pages: book.pages?.map((page) => ({
          id: page.id,
          number: page.number,
          year: page.year,
          stretch: page.stretch.id,
          games: page.tasks.map((task) => task.slug),
        })),
      }));
    for (const locale of LOCALES)
      for (const hero of FRIENDS)
        expect(bones(storyFor(hero, locale))).toEqual(bones(storyFor("frank", locale)));
  });

  it("brings Frank where the hero was met, and the others where they always were", () => {
    const met = (hero: CompanionId) =>
      storyFor(hero, "it")
        .notebooks.slice(0, 4)
        .map((book) => book.reaches);
    expect(met("frank")).toEqual(["paolo", "maria", "rosa", "laura"]);
    expect(met("paolo")).toEqual(["frank", "maria", "rosa", "laura"]);
    expect(met("maria")).toEqual(["paolo", "frank", "rosa", "laura"]);
    expect(met("rosa")).toEqual(["paolo", "maria", "frank", "laura"]);
    expect(met("laura")).toEqual(["paolo", "maria", "rosa", "frank"]);
  });
});

describe.each(WHO)("the story as %s tells it", (hero) => {
  it.each(LOCALES)("can be shown, with no mark left in it (%s)", (locale) => {
    const story = storyFor(hero, locale);
    expect(story.companion).toBe(hero);
    expect(storyProblems(story)).toEqual([]);
    for (const { where, text } of sentences(story)) {
      const left = text.replaceAll("{name}", "");
      expect([where, /[{}|]|hero|undefined/.test(left)]).toEqual([where, false]);
    }
  });

  it("has the same bones in both languages", () => {
    expect(pairProblems(storyFor(hero, "it"), storyFor(hero, "en"))).toEqual([]);
  });

  it("is told by them, and Frank is somebody they meet", () => {
    for (const locale of LOCALES) {
      const all = sentences(storyFor(hero, locale));
      const naming = (name: string) =>
        all.filter(({ text }) => new RegExp(`\\b${name}\\b`).test(text)).length;
      for (const who of WHO) expect([who, naming(NAME[who]) > 0]).toEqual([who, true]);
      // Franco is what they called Frank as a boy, and nobody else
      expect(naming("Franco") > 0).toBe(hero === "frank");
    }
  });
});

/** What the hero says or hears of themselves: as a man, as a woman. */
const AGREE: Record<
  (typeof LOCALES)[number],
  [where: string, man: string, woman: string][]
> = {
  it: [
    ["words.opening", "sono arrivato a cinque anni", "sono arrivata a cinque anni"],
    ["words.opening", "Io sono rimasto con", "Io sono rimasta con"],
    ["frank-1-01.memory", "Siamo saliti in valle", "Siamo salite in valle"],
    ["frank-1-01.memory", "Mi ha preso in braccio", "Mi ha presa in braccio"],
    ["frank-1-04.bridge", "da bambino la scrivevo", "da bambina la scrivevo"],
    ["frank-1-04.memory", "mi ha chiamato alla", "mi ha chiamata alla"],
    ["frank-1-05.memory", "mi sono girato", "mi sono girata"],
    ["frank-1-05.memory", "Andavo da solo.", "Andavo da sola."],
    ["frank-1-06.memory", "mi ha visto con", "mi ha vista con"],
    ["frank-1-06.memory", "come un signore", "come una signora"],
    ["frank-1-08.hint", "oggi ci sto largo", "oggi sto comoda"],
    ["frank-1-12.memory", "Ci sono tornato da grande", "Ci sono tornata da grande"],
    ["frank-1.ending.letter", "Nonno, ho letto", "Nonna, ho letto"],
    ["frank-8.plan.11.line", "“Nonno, indovina", "“Nonna, indovina"],
  ],
  en: [
    ["frank-1.ending.letter", "Nonno, I", "Nonna, I"],
    ["frank-8.plan.11.line", "Nonno,", "Nonna,"],
  ],
};

/** A man's words that would only be there if a mark had been missed. */
const A_MAN =
  /\b(nonno|da bambino|da solo|da ragazzo|(?:sono|ero|mi sono|siamo) (?:stat|andat|arrivat|tornat|salit|rimast|girat|fermat|partit|nat|cresciut)[oi]|mi ha(?:nno)? (?:pres|vist|chiamat|seguit|portat|guardat|aspettat)o|stanco|contento|grandpa|grandfather|his granddaughter|as a boy)\b/gi;

describe("every word agrees with whoever is followed", () => {
  it.each(WHO)("%s: the sentences listed by hand", (hero) => {
    for (const locale of LOCALES)
      for (const [where, man, woman] of AGREE[locale]) {
        const text = textAt(storyFor(hero, locale), where);
        const [said, other] = TELLERS[hero].woman ? [woman, man] : [man, woman];
        expect([where, text]).toEqual([where, expect.stringContaining(said)]);
        expect(text).not.toContain(other);
      }
  });

  it.each(WOMEN)("%s: no man's word is left of her", (hero) => {
    for (const locale of LOCALES)
      for (const { where, text } of sentences(storyFor(hero, locale))) {
        // at Christmas lunch it is her own grandfather who sits at the head of the table
        if (where === "frank-1-08.memory") continue;
        const men = text.match(A_MAN) ?? [];
        expect([where, men]).toEqual([where, []]);
      }
  });

  it("tells each memory in about sixty words, whoever tells it", () => {
    for (const hero of WHO)
      for (const locale of LOCALES)
        for (const page of storyFor(hero, locale).notebooks[0].pages ?? []) {
          const count = page.memory.split(/\s+/).filter(Boolean).length;
          expect([hero, page.id, count >= 45 && count <= 80]).toEqual([
            hero,
            page.id,
            true,
          ]);
        }
  });
});
