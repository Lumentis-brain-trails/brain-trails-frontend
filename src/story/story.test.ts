// Copied from brain-trails-app/src/story/story.test.ts by `npm run story`: the app is the source.
// Never edited here.
import { describe, expect, it } from "vitest";
import { WHO } from "@/components/cast/shapes";

import { NEVER_SAID, pairProblems, sentences, storyProblems } from "./check";
import { storyFor, storyLocale } from "./index";
import type { Page } from "./types";

const it_ = storyFor("frank", "it");
const en = storyFor("frank", "en");
const pages = (story: typeof en): readonly Page[] => story.notebooks[0].pages ?? [];
const words = (text: string): number => text.split(/\s+/).filter(Boolean).length;

describe("Frank's story", () => {
  it("can be shown, in both languages", () => {
    expect(storyProblems(it_)).toEqual([]);
    expect(storyProblems(en)).toEqual([]);
  });

  it("has the same bones in Italian and in English", () => {
    expect(pairProblems(it_, en)).toEqual([]);
    expect(it_.locale).toBe("it");
    expect(en.locale).toBe("en");
  });

  it("is really translated: no sentence is the same in the two languages", () => {
    const italian = sentences(it_);
    const same = sentences(en).filter(
      (sentence, i) => sentence.text === italian[i].text && /\s/.test(sentence.text)
    );
    expect(same.map((sentence) => sentence.where)).toEqual([]);
  });

  it("has the first notebook written, twelve pages, and the others outlined", () => {
    expect(it_.notebooks.map((book) => book.title)).toEqual([
      "In valle",
      "All’alpeggio",
      "Lucia",
      "Il lavoro",
      "Elena",
      "L’estate di Pietro",
      "Chi ci manca",
      "Di nuovo nel mondo",
      "Le lettere di Pietro",
    ]);
    expect(it_.notebooks.map((book) => book.years)).toEqual([
      "1955–1962",
      "1963–1968",
      "1969–1974",
      "1970–1985",
      "1976–1990",
      "1985",
      "",
      "2026",
      "",
    ]);
    expect(pages(it_)).toHaveLength(12);
    for (const book of it_.notebooks.slice(1)) expect(book.pages).toBeUndefined();
    expect(it_.notebooks.map((book) => book.reaches)).toEqual([
      "paolo",
      "maria",
      "rosa",
      "laura",
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("tells the twelve places of the design, in its order, the sixth moved to the mountains", () => {
    expect(pages(it_).map((page) => `${page.place}, ${page.year}`)).toEqual([
      "La stazione, 1955",
      "Il mercato, 1956",
      "La cucina della nonna, 1956",
      "La scuola, 1957",
      "La rotonda, 1958",
      "La strada delle mucche, 1958",
      "Il forno, 1959",
      "Il pranzo di Natale, 1959",
      "L’officina, 1960",
      "Il binario, 1960",
      "La festa in piazza, 1961",
      "Il fiume, 1962",
    ]);
  });

  it("plays at each place the game the design gives it, where the app has it", () => {
    const lead = pages(it_).map((page) => page.tasks[0].slug);
    expect(lead[1]).toBe("banco-del-mercato");
    expect(lead[2]).toBe("cucina");
    expect(lead[4]).toBe("rotonda-amici");
    expect(lead[5]).toBe("attraversamento");
    expect(lead[7]).toBe("pranzo");
    expect(lead[8]).toBe("montaggio");
    // he arrives to a lunch laid for twelve
    expect(lead[11]).toBe("pranzo");
  });

  it("keeps what the design wrote, told in the valley", () => {
    const [station, market, , , roundabout] = pages(it_);
    expect(station.memory).toContain(
      "con il treno della sera: io, la mamma e una valigia legata con lo spago."
    );
    expect(station.memory).toContain("sotto il grande orologio. Mi ha preso in braccio");
    expect(market.memory).toContain(
      "Al banco della signora Rosa la frutta era messa in fila come in un quadro."
    );
    expect(market.memory).toContain("“Le storte sono le più dolci”, mi ha detto.");
    expect(roundabout.memory).toContain(
      "“Ti tengo, ti tengo”, diceva. A un certo punto mi sono girato: lui era fermo in fondo, con le mani in tasca, e rideva. Andavo da solo. Ho insegnato così anche a mia figlia, e poi a Marta."
    );
    expect(market.question).toBe("Al mercato, da chi andavi tu?");
    expect(roundabout.question).toBe("Chi ti ha insegnato ad andare in bicicletta?");
    expect(roundabout.hint).toBe("Oggi coloriamo la rotonda. C’entra una bicicletta.");
    const ending = it_.notebooks[0].ending;
    expect(ending?.thanks).toMatch(
      /^Grazie, \{name\}\. Senza di te queste pagine sarebbero rimaste a matita/
    );
    expect(ending?.letter.text).toMatch(/^Nonno, ho letto tutto il quaderno\./);
    expect(ending?.letter.text).toMatch(/tu mi porti alla rotonda\.$/);
    expect(ending?.letter.signature).toBe("Marta");
  });

  it("happens in the mountains: a city and the sea are nowhere he has lived", () => {
    // Toronto is far away: a letter, somebody leaving, somebody coming back
    const elsewhere = /\b(città|mare|spiaggia|city|sea|seaside|beach)\b/i;
    for (const story of [it_, en])
      for (const { where, text } of sentences(story)) {
        // the ninth notebook is uncle Pietro's own, written from Toronto
        if (where.startsWith("frank-9.")) continue;
        expect([where, elsewhere.test(text)]).toEqual([where, false]);
      }
  });

  it("has no telephone before the last notebook brings the line back", () => {
    const calls = /\b(squilla|telefonata|rings|phone call)\b/i;
    for (const story of [it_, en])
      for (const page of pages(story))
        for (const task of page.tasks)
          expect([page.id, calls.test(task.reason)]).toEqual([page.id, false]);
  });

  it("plans the last notebook: twelve pages that bring the whole first one back", () => {
    for (const story of [it_, en]) {
      const plans = story.notebooks.filter((book) => book.plan);
      expect(plans.map((book) => book.id)).toEqual(["frank-8"]);
      const plan = plans[0].plan ?? [];
      expect(plan).toHaveLength(12);
      const back = new Set(plan.flatMap((page) => page.bringsBack));
      expect([...back].sort((a, b) => a - b)).toEqual(
        pages(story).map((page) => page.number)
      );
    }
  });

  it("tells each memory in about sixty words, in the first person", () => {
    for (const story of [it_, en])
      for (const page of pages(story)) {
        const count = words(page.memory);
        expect([page.id, count >= 45 && count <= 80]).toEqual([page.id, true]);
      }
    for (const page of pages(it_))
      expect(page.memory).toMatch(/\b(io|mi|me|avevo|ero|eravamo)\b/i);
    for (const page of pages(en)) expect(page.memory).toMatch(/\b(I|me|my|we|us)\b/);
  });

  it("asks a question on every page, and says where the walk goes", () => {
    for (const story of [it_, en])
      for (const page of pages(story)) {
        expect(page.question.trim().endsWith("?")).toBe(true);
        expect(page.hint.length).toBeGreaterThan(10);
        expect(page.bridge.length).toBeGreaterThan(10);
        expect(page.stretch.description.length).toBeGreaterThan(10);
      }
  });

  it("walks from where the last stretch ended", () => {
    for (const story of [it_, en]) {
      const all = pages(story);
      all
        .slice(1)
        .forEach((page, i) => expect(page.stretch.from).toBe(all[i].stretch.to));
    }
  });

  it("asks nobody whether they are a man or a woman", () => {
    // a past participle or an adjective said of the person would have to agree
    for (const page of pages(it_))
      expect(page.question).not.toMatch(/\b(sei|eri|fosti|da)\s+\w*(at|it|ut|ol)[oa]\b/i);
    expect("Ti ricordi il giorno in cui sei arrivata?").toMatch(
      /\b(sei|eri|fosti|da)\s+\w*(at|it|ut|ol)[oa]\b/i
    );
    expect(it_.words.brambles).not.toMatch(
      /\b(tornat[oa]|bentornat[oa]|benvenut[oa])\b/i
    );
  });

  it("never speaks of health, and never of forgetting", () => {
    for (const story of [it_, en])
      for (const { where, text } of sentences(story))
        expect([where, NEVER_SAID.test(text)]).toEqual([where, false]);
    expect(NEVER_SAID.test("These games prevent decline")).toBe(true);
    expect(NEVER_SAID.test("Questi giochi curano la memoria")).toBe(true);
    expect(NEVER_SAID.test("Questi giochi fanno guarire")).toBe(true);
    // "guardo" is how Frank looks at things: it is not a banned word
    expect(NEVER_SAID.test("Guardo una volta sola")).toBe(false);
  });
});

describe("the story for whoever is followed", () => {
  it("is everybody's own, and Frank's for whoever chose all five", () => {
    for (const who of WHO) {
      const story = storyFor(who, "it-IT");
      expect(story.companion).toBe(who);
      expect(story.locale).toBe("it");
      // the same object every time: a screen can depend on it
      expect(storyFor(who, "it")).toBe(story);
    }
    expect(storyFor("everyone", "en-GB")).toBe(en);
  });

  it("speaks Italian to Italian locales and English to everybody else", () => {
    expect(storyLocale("it")).toBe("it");
    expect(storyLocale("it-CH")).toBe("it");
    expect(storyLocale("en-US")).toBe("en");
    expect(storyLocale("fr")).toBe("en");
  });
});
