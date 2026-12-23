import { expect, test } from "vitest";
import { placesFor } from "@/components/shell/places";
import { detour, frameOf, surfaceOf } from "./surface";

const app = { shell: "app" as const, screens: true };

test("who trains gets the glass; who works keeps the rail", () => {
  expect(surfaceOf({ ...app, kind: "personal" })).toBe("glass");
  for (const kind of ["practice", "lab", "school"])
    expect(surfaceOf({ ...app, kind })).toBe("classic");
  // somebody's patient, whatever the flags
  expect(surfaceOf({ shell: "client", kind: undefined, screens: false })).toBe(
    "glass"
  );
  // a carer who is a patient too: the workspace they are in decides
  const both = { shell: "app" as const, patient: true, screens: false };
  expect(surfaceOf({ ...both, kind: "personal" })).toBe("glass");
  expect(surfaceOf({ ...both, kind: "practice" })).toBe("classic");
  // the flags off: as before
  expect(surfaceOf({ ...app, screens: false, kind: "personal" })).toBe(
    "classic"
  );
});

test("nothing is decided while an answer is awaited", () => {
  expect(surfaceOf({ shell: undefined, kind: "personal", screens: true })).toBe(
    null
  );
  expect(surfaceOf({ ...app, screens: null, kind: "personal" })).toBeNull();
  expect(surfaceOf({ ...app, kind: undefined })).toBeNull();
});

test("each page has its frame", () => {
  for (const path of ["/today", "/path", "/exercises/cucina", "/island"])
    expect(frameOf(path, null), path).toBe("glass");
  expect(frameOf("/today/run/a1", "glass")).toBe("bare");
  for (const path of ["/home", "/protocols", "/patients/1", "/pathology"])
    expect(frameOf(path, "glass"), path).toBe("rail");
  expect(frameOf("/account", "glass")).toBe("glass");
  expect(frameOf("/account", "classic")).toBe("rail");
  expect(frameOf("/account", null)).toBeNull();
});

test("the front door leads to the page the account has", () => {
  expect(detour("/home", "glass", false)).toBe("/today");
  expect(detour("/home", "classic", false)).toBeNull();
  expect(detour("/home", null, false)).toBeNull();
  // a patient has no other page
  for (const path of ["/home", "/protocols", "/recordings/r1"])
    expect(detour(path, "glass", true), path).toBe("/today");
  expect(detour("/account/clinic", "glass", true)).toBeNull();
  expect(detour("/island", "glass", true)).toBeNull();
  // who has the rail has no Today
  expect(detour("/today", "classic", false)).toBe("/home");
  expect(detour("/island", "classic", false)).toBe("/home");
  expect(detour("/account/clinic", "classic", false)).toBe("/account");
  expect(detour("/account/import", "classic", false)).toBeNull();
});

const keys = (over: Partial<Parameters<typeof placesFor>[0]>): string[] =>
  placesFor({
    surface: "glass",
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
  expect(keys({ surface: "classic" })).toEqual(["home", "games"]);
});
