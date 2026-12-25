import { expect, test } from "vitest";
import { isPlace, placesFor } from "@/components/shell/places";
import type { Workspace } from "@/lib/workspace";
import { FIRST, deskFor, detour, frameOf, surfaceOf } from "./surface";

test("who trains has the glass; a clinic at work has the desk", () => {
  expect(surfaceOf({ shell: "app", kind: "personal" })).toBe("glass");
  expect(surfaceOf({ shell: "app", kind: "practice" })).toBe("clinic");
  // somebody's patient, wherever they are
  expect(surfaceOf({ shell: "client", kind: undefined })).toBe("glass");
  expect(surfaceOf({ shell: "client", kind: "practice" })).toBe("glass");
});

test("nothing is decided while an answer is awaited", () => {
  expect(surfaceOf({ shell: undefined, kind: "personal" })).toBeNull();
  expect(surfaceOf({ shell: "app", kind: undefined })).toBeNull();
});

test("each page has its frame", () => {
  for (const path of [
    "/today",
    "/notices",
    "/path",
    "/exercises/cucina",
    "/island",
  ])
    expect(frameOf(path, null), path).toBe("glass");
  expect(frameOf("/today/run/a1", "glass")).toBe("bare");
  for (const path of ["/clinic", "/patients/1", "/admin", "/pathology"])
    expect(frameOf(path, "clinic"), path).toBe("desk");
  expect(frameOf("/account", "glass")).toBe("glass");
  expect(frameOf("/account", "clinic")).toBe("desk");
  expect(frameOf("/account", null)).toBeNull();
});

test("an address of the other room leads to one's own first page", () => {
  expect(detour("/today", "glass", false)).toBeNull();
  expect(detour("/today", null, false)).toBeNull();
  for (const path of ["/clinic", "/patients/p1", "/people"])
    expect(detour(path, "glass", false), path).toBe("/today");
  // the admin's pages are an admin's; with the role not known nobody is moved
  for (const path of ["/admin", "/admin/people/u1"]) {
    expect(detour(path, "glass", false), path).toBeNull();
    expect(detour(path, null, false, "user"), path).toBeNull();
    for (const room of ["glass", "clinic"] as const) {
      expect(detour(path, room, false, "admin"), path).toBeNull();
      expect(detour(path, room, false, "user"), path).toBe(FIRST[room]);
    }
  }
  expect(detour("/administration", "glass", false, "user")).toBeNull();
  expect(detour("/account/open-clinic", "glass", false)).toBeNull();
  // a patient has the training pages and no other
  for (const path of ["/patients/p1", "/admin"])
    expect(detour(path, "glass", true), path).toBe("/today");
  expect(detour("/account/clinic", "glass", true)).toBeNull();
  expect(detour("/island", "glass", true)).toBeNull();
  // what is behind the bell is for the same people as Today: alone or as a patient,
  // and never a page of a clinic at work
  expect(detour("/notices", "glass", false)).toBeNull();
  expect(detour("/notices", "glass", true)).toBeNull();
  expect(detour("/notices", "clinic", false)).toBe("/clinic");
  // "Why trails" is a page of the person's room like how the app looks: theirs alone or
  // as a patient, in the glass frame, and not a page of a clinic at work
  for (const path of ["/account/look", "/account/trails"]) {
    expect(frameOf(path, "glass"), path).toBe("glass");
    expect(detour(path, "glass", false), path).toBeNull();
    expect(detour(path, "glass", true), path).toBeNull();
    expect(detour(path, "clinic", false), path).toBe("/account");
  }
  // a clinic at work has no Today of the person's
  for (const path of ["/today", "/island", "/exercises"])
    expect(detour(path, "clinic", false), path).toBe("/clinic");
  expect(detour("/patients/p1", "clinic", false)).toBeNull();
  expect(detour("/account/clinic", "clinic", false)).toBe("/account");
  expect(detour("/account/security", "clinic", false)).toBeNull();
});

test("a page of the desk takes whoever works in a clinic to work, from their own room", () => {
  const clinic = { id: "c", kind: "practice" } as Workspace;
  const other = { id: "d", kind: "practice" } as Workspace;
  for (const path of ["/clinic", "/patients", "/patients/p1", "/people"])
    expect(deskFor(path, "glass", false, [clinic, other]), path).toBe(clinic);
  // not from a page of their own room, and not while the room is unknown
  expect(deskFor("/today", "glass", false, [clinic])).toBeNull();
  expect(deskFor("/welcome", "glass", false, [clinic])).toBeNull();
  expect(deskFor("/patients", null, false, [clinic])).toBeNull();
  // already at work: nothing to enter
  expect(deskFor("/patients", "clinic", false, [clinic])).toBeNull();
  // a person with no seat, and somebody's patient: Today, as before (`detour`)
  expect(deskFor("/patients", "glass", false, [])).toBeNull();
  expect(deskFor("/patients", "glass", true, [clinic])).toBeNull();
});

const keys = (over: Partial<Parameters<typeof placesFor>[0]>): string[] =>
  placesFor({
    tier: "free",
    program: false,
    exercises: true,
    ...over,
  }).map((p) => p.key);

test("the places: what an account does not have is absent, and never more than five", () => {
  const all = ["today", "path", "games", "progress", "me"];
  expect(keys({})).toEqual(["today", "games", "me"]);
  expect(keys({ tier: "pro" })).toEqual(all);
  expect(keys({ tier: "premium" })).toEqual(all);
  // a clinic's patient on Free: the same places as Pro
  expect(keys({ program: true })).toEqual(all);
  expect(keys({ tier: null, exercises: false })).toEqual(["today", "me"]);
});

test("the bell's page is still Today's place in the bar", () => {
  const [today, , me] = placesFor({
    tier: "free",
    program: false,
    exercises: true,
  });
  expect(today.key).toBe("today");
  expect(isPlace(today, "/notices")).toBe(true);
  expect(isPlace(me, "/notices")).toBe(false);
});
