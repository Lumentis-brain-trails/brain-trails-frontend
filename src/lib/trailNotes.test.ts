import { expect, test } from "vitest";
import en from "../../messages/en.json";
import it from "../../messages/it.json";
import {
  BETWEEN_NOTES,
  END_NOTE,
  TRAIL_NOTES,
  dayOfYear,
  noteFor,
} from "./trailNotes";

const day = (month: number, date: number, hour = 12) =>
  new Date(2026, month - 1, date, hour);

test("the day of the year is the person's own calendar day", () => {
  expect(dayOfYear(day(1, 1, 0))).toBe(1);
  expect(dayOfYear(day(1, 1, 23))).toBe(1);
  expect(dayOfYear(day(3, 1))).toBe(60);
  expect(dayOfYear(day(12, 31))).toBe(365);
  expect(dayOfYear(new Date(2028, 11, 31))).toBe(366);
});

test("the same day and the same pause always read the same", () => {
  for (let position = 0; position < 6; position++)
    expect(noteFor(day(12, 24, 8), position)).toBe(
      noteFor(day(12, 24, 21), position)
    );
  expect(noteFor(day(12, 24), "end")).toBe(noteFor(day(12, 24), "end"));
});

test("two pauses of one session, and the same pause on two days, read differently", () => {
  expect(noteFor(day(12, 24), 1)).not.toBe(noteFor(day(12, 24), 2));
  expect(noteFor(day(12, 24), 1)).not.toBe(noteFor(day(12, 25), 1));
  // a week of days at one pause goes through every sentence there is for it
  const week = Array.from({ length: 7 }, (_, i) => noteFor(day(6, 1 + i), 1));
  expect([...week].sort()).toEqual([...BETWEEN_NOTES]);
});

test("the closing sentence is the end's, and never said between two games", () => {
  for (let d = 1; d <= 366; d++) {
    const date = new Date(2028, 0, d);
    expect(noteFor(date, "end")).toBe(END_NOTE);
    for (const position of [-3, 0, 1, 2, 3, 7, 40, 2.6])
      expect(BETWEEN_NOTES).toContain(noteFor(date, position));
  }
  expect(BETWEEN_NOTES).not.toContain(END_NOTE);
});

test("every sentence is written in both languages, and none is left unused", () => {
  for (const catalogue of [en, it]) {
    const written = Object.keys(catalogue.app.trails.notes).sort();
    expect(written).toEqual([...TRAIL_NOTES].sort());
    for (const key of TRAIL_NOTES)
      expect(catalogue.app.trails.notes[key].length).toBeGreaterThan(10);
  }
});
