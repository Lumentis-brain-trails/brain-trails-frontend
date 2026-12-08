import { expect, test } from "vitest";
import { ApiRequestError } from "@/lib/api";
import type { MyEntitlements } from "@/lib/entitlements";
import { type MyProgram, rhythmCircles, trainingView } from "./programs";

const ent = (tier: MyEntitlements["tier"]): MyEntitlements => ({
  enabled: true,
  tier,
  grants: [],
  trial_available: tier === "free",
});
const ok = <T>(data: T) => ({ data, error: null, isError: false });
const pending = { data: undefined, error: null, isError: false };
const failed = (status: number, code: string) => ({
  data: undefined,
  error: new ApiRequestError(status, { code, message: code }),
  isError: true,
});
const program = { program: "calm-path" } as MyProgram;

test("loading until both the tier and the program have answered", () => {
  expect(trainingView(pending, pending).kind).toBe("loading");
  expect(trainingView(ok(ent("pro")), pending).kind).toBe("loading");
});

test("Pro gets the path and their history", () => {
  const view = trainingView(ok(ent("pro")), ok(program));
  expect(view).toMatchObject({ kind: "program", history: true });
});

test("a clinic's patient on Free gets their carer's program, never their history", () => {
  const view = trainingView(ok(ent("free")), ok(program));
  expect(view).toMatchObject({ kind: "program", history: false });
});

test("Free without a carer's program gets the Free screen", () => {
  const view = trainingView(ok(ent("free")), failed(403, "tier_required"));
  expect(view.kind).toBe("free");
});

test("a client waiting for their carer, and other failures", () => {
  expect(trainingView(ok(ent("pro")), failed(404, "no_program"))).toMatchObject(
    { kind: "waiting", history: true }
  );
  expect(trainingView(ok(ent("pro")), failed(500, "boom")).kind).toBe("error");
  expect(trainingView(failed(500, "boom"), pending).kind).toBe("error");
});

test("the week's rhythm as circles: done first, extra sessions add circles", () => {
  expect(rhythmCircles({ due: 3, done: 2 })).toEqual([true, true, false]);
  expect(rhythmCircles({ due: 3, done: 4 })).toEqual([true, true, true, true]);
  expect(rhythmCircles({ due: 0, done: 0 })).toEqual([]);
});
