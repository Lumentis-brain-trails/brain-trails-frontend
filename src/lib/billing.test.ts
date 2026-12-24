import { afterEach, describe, expect, test, vi } from "vitest";
import {
  type Plan,
  type Subscription,
  leaveFor,
  outcomeOf,
  planFor,
  price,
  sellsHere,
  turningDay,
} from "./billing";

afterEach(() => {
  vi.unstubAllGlobals();
  delete (globalThis as { Capacitor?: unknown }).Capacitor;
});

const PLANS: Plan[] = [
  { tier: "pro", period: "month", amount: 990, currency: "eur" },
  { tier: "pro", period: "year", amount: 9900, currency: "eur" },
  { tier: "premium", period: "month", amount: 1990, currency: "eur" },
];

const subscription = (over: Partial<Subscription> = {}): Subscription => ({
  tier: "pro",
  period: "month",
  status: "active",
  renews_at: "2027-01-24T10:00:00Z",
  ends_at: null,
  cancel_at_period_end: false,
  ...over,
});

describe("price", () => {
  test("cents become the amount, written the reader's way", () => {
    expect(price(PLANS[0], "en")).toBe("€9.90");
    // Italian puts the sign after, behind a no-break space
    expect(price(PLANS[0], "it").replace(/\s/g, " ")).toBe("9,90 €");
    expect(price({ amount: 1200, currency: "usd" }, "en")).toBe("$12.00");
  });
});

describe("planFor", () => {
  test("the plan of a tier and a period, or none", () => {
    expect(planFor(PLANS, "pro", "year")?.amount).toBe(9900);
    expect(planFor(PLANS, "premium", "year")).toBeNull();
  });
});

describe("outcomeOf", () => {
  test("only what Stripe's pages come back with", () => {
    expect(outcomeOf("success")).toBe("success");
    expect(outcomeOf("cancel")).toBe("cancel");
    expect(outcomeOf("portal")).toBe("portal");
    expect(outcomeOf("paid")).toBeNull();
    expect(outcomeOf(null)).toBeNull();
  });
});

describe("turningDay", () => {
  test("the next payment while it renews", () => {
    expect(turningDay(subscription())).toBe("2027-01-24T10:00:00Z");
  });

  test("the day it stops once it was cancelled", () => {
    expect(
      turningDay(
        subscription({
          cancel_at_period_end: true,
          renews_at: null,
          ends_at: "2027-02-01T00:00:00Z",
        })
      )
    ).toBe("2027-02-01T00:00:00Z");
  });

  test("nothing when the backend names no day", () => {
    expect(
      turningDay(subscription({ status: "past_due", renews_at: null }))
    ).toBeNull();
  });
});

describe("leaveFor", () => {
  test("a web address is opened", () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    expect(leaveFor("https://checkout.stripe.test/c/cs_1")).toBe(true);
    expect(assign).toHaveBeenCalledWith("https://checkout.stripe.test/c/cs_1");
  });

  test("anything else is not", () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    expect(leaveFor("javascript:alert(1)")).toBe(false);
    expect(leaveFor("braintrails://plan")).toBe(false);
    expect(leaveFor("not an address")).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("sellsHere", () => {
  test("a browser sells, the native shell does not", () => {
    expect(sellsHere()).toBe(true);
    (globalThis as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
    };
    expect(sellsHere()).toBe(false);
  });
});
