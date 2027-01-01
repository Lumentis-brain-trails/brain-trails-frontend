// Copied from brain-trails-app/src/lib/storyNotes.test.ts by `npm run twins`: the app is the source.
// Never edited here.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "@/lib/api";
import { storage } from "@/lib/storage";
import { clearNotes, deliverNotes, holdNote } from "@/lib/storyNotes";
import { keepAccount } from "@/lib/whose";

const setAccountHere = (account: string) =>
  keepAccount({ account, open: false });

const put = vi.spyOn(api, "put");
const held = () => storage.getJson<{ text: string }[]>("story-notes-held", []);

beforeEach(() => {
  put.mockReset();
  setAccountHere("ada");
});
afterEach(() => {
  for (const account of ["ada", "bruno"]) {
    setAccountHere(account);
    clearNotes();
  }
});

test("only one's own notes are sent; another person's wait for them", async () => {
  put.mockResolvedValue(undefined);
  holdNote(1, "Ada's");
  setAccountHere("bruno");
  expect(await deliverNotes()).toBe(false);
  expect(put).not.toHaveBeenCalled();
  clearNotes();
  expect(held()).toHaveLength(1);
  setAccountHere("ada");
  expect(await deliverNotes()).toBe(true);
  expect(put.mock.calls[0].slice(0, 2)).toEqual(["me/story-notes/1", { text: "Ada's" }]);
  expect(held()).toEqual([]);
});

test("words written while the ones before are on their way are not lost", async () => {
  put.mockImplementationOnce(async () => holdNote(1, "second"));
  holdNote(1, "first");
  await deliverNotes();
  expect(held().map((n) => n.text)).toEqual(["second"]);
});

test("a page holds its last words only, and a server in trouble loses none", async () => {
  put.mockRejectedValue(new Error("no network"));
  holdNote(2, "one");
  holdNote(2, "two");
  expect(await deliverNotes()).toBe(false);
  expect(held().map((n) => n.text)).toEqual(["two"]);
});
