// Copied from brain-trails-app/src/lib/sessionPlace.test.ts by `npm run twins`: the app is the source.
// Never edited here.
import { beforeEach, expect, test } from "vitest";
import {
  clearPlaces,
  forgetPlace,
  gamesDone,
  keepPlace,
  sessionOf,
  stepsDone,
} from "@/lib/sessionPlace";
import { storage } from "@/lib/storage";
import { keepAccount } from "@/lib/whose";

const setAccountHere = (account: string) =>
  keepAccount({ account, open: false });

const NOON = new Date(2026, 11, 26, 12);
const LATER = new Date(2026, 11, 26, 21);
const TOMORROW = new Date(2026, 11, 27, 9);
const session = sessionOf({ enrolment_id: "e1", sessions_done: 4 })!;

beforeEach(() => {
  storage.remove("session-place");
  setAccountHere("anna");
});

test("a session is named by the enrolment and by the sessions finished before it", () => {
  expect(session).toBe("e1:4");
  expect(sessionOf(undefined)).toBeNull();
  expect(gamesDone(null, NOON)).toEqual([]);
});

test("the games played stay for the day, and only for that session", () => {
  keepPlace(session, ["cucina"], NOON);
  keepPlace(session, ["cucina", "sentieri"], NOON);
  expect(gamesDone(session, LATER)).toEqual(["cucina", "sentieri"]);
  // one more session was finished since, here or elsewhere
  expect(gamesDone("e1:5", LATER)).toEqual([]);
  expect(gamesDone(session, TOMORROW)).toEqual([]);
});

test("a finished session leaves no place, and another day's goes with the next one", () => {
  keepPlace(session, ["cucina"], NOON);
  forgetPlace(session);
  expect(gamesDone(session, NOON)).toEqual([]);
  keepPlace(session, ["cucina"], NOON);
  keepPlace("e1:5", ["sentieri"], TOMORROW);
  expect(gamesDone(session, NOON)).toEqual([]);
});

test("signing out forgets one's own places and leaves another person's", () => {
  keepPlace(session, ["cucina"], NOON);
  setAccountHere("bruno");
  keepPlace("e2:0", ["sentieri"], NOON);
  clearPlaces();
  expect(gamesDone("e2:0", NOON)).toEqual([]);
  expect(gamesDone(session, NOON)).toEqual(["cucina"]);
});

test("each game played stands for one step; rests and measurements are done anew", () => {
  const steps = [
    { id: "rest", slug: null },
    { id: "1", slug: "cucina" },
    { id: "2", slug: "cucina" },
    { id: "3", slug: "sentieri" },
  ];
  expect([...stepsDone(steps, ["cucina", "banco"])]).toEqual(["1"]);
  expect([...stepsDone(steps, ["sentieri", "cucina", "cucina"])]).toEqual([
    "1",
    "2",
    "3",
  ]);
});

test("a session with nothing left to play is played whole", () => {
  expect(stepsDone([{ id: "1", slug: "cucina" }], ["cucina"]).size).toBe(0);
});
