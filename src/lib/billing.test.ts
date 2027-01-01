import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leaveForPayment, outcomeOf, price, takeBuying } from "./billing";

describe("a price", () => {
  it("is read in the person's language, from the currency's smallest unit", () => {
    expect(price({ amount: 900, currency: "eur" }, "en-GB")).toBe("€9.00");
    expect(price({ amount: 900, currency: "eur" }, "it-IT")).toMatch(
      /^9,00\s€$/
    );
    expect(price({ amount: 7900, currency: "cad" }, "en-CA")).toBe("$79.00");
  });
});

describe("the way back from Stripe's page", () => {
  it("says how it went, and nothing it does not know", () => {
    expect(outcomeOf("?outcome=success")).toBe("success");
    expect(outcomeOf("?a=1&outcome=cancel")).toBe("cancel");
    expect(outcomeOf("?outcome=portal")).toBe("portal");
    expect(outcomeOf("?outcome=refunded")).toBeNull();
    expect(outcomeOf("")).toBeNull();
  });
});

describe("leaving for the payment page", () => {
  const assign = vi.fn();
  beforeEach(() => {
    assign.mockClear();
    window.sessionStorage.clear();
    vi.stubGlobal("location", { ...window.location, assign });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("goes to the link and remembers, in this tab, what was being bought", () => {
    expect(
      leaveForPayment("https://checkout.stripe.com/c/pay_1", "premium")
    ).toBe(true);
    expect(assign).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay_1");
    expect(takeBuying()).toBe("premium");
    // read once
    expect(takeBuying()).toBeNull();
  });

  it("follows nothing that is not a web address", () => {
    expect(leaveForPayment("javascript:alert(1)", "pro")).toBe(false);
    expect(leaveForPayment("/account/plan", "pro")).toBe(false);
    expect(assign).not.toHaveBeenCalled();
    expect(takeBuying()).toBeNull();
  });

  it("forgets an older purchase when the page opened is the portal", () => {
    leaveForPayment("https://checkout.stripe.com/c/pay_1", "pro");
    leaveForPayment("https://billing.stripe.com/p/session_1");
    expect(takeBuying()).toBeNull();
  });

  it("believes only a plan that can be bought", () => {
    window.sessionStorage.setItem("bt-plan-buying", "free");
    expect(takeBuying()).toBeNull();
  });
});
