/** Your plan, where this site may sell: prices, Stripe's page, the way back. */
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../../../messages/en.json";
import {
  type World,
  answer,
  newWorld,
  patientWorld,
  renderApp,
} from "@/test/person";
import PlanPage from "./page";

let world: World = newWorld();
const get = vi.fn((path: string) => answer(world, path));
const post = vi.fn(
  async (...sent: [path: string, body?: unknown]) =>
    sent && { url: "https://checkout.stripe.com/c/pay_1" }
);
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => get(p),
    post: (p: string, body?: unknown) => post(p, body),
  },
}));
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/account/plan",
  useRouter: () => ({ replace, push: vi.fn() }),
}));
const leave = vi.hoisted(() => ({ went: vi.fn(() => true) }));
vi.mock("@/lib/billing", async (orig) => ({
  ...(await orig<typeof import("@/lib/billing")>()),
  leaveForPayment: leave.went,
}));

const t = en.app.me.plan;
const PLANS = {
  enabled: true,
  can_buy: true,
  plans: [
    { tier: "pro", period: "month", amount: 900, currency: "eur" },
    { tier: "pro", period: "year", amount: 9000, currency: "eur" },
    { tier: "premium", period: "month", amount: 1900, currency: "eur" },
    { tier: "premium", period: "year", amount: 19000, currency: "eur" },
  ],
  subscription: null,
};
const at = (search: string) => window.history.replaceState(null, "", search);

beforeEach(() => {
  world = newWorld();
  world.features = { ...world.features, billing: true };
  world.answers["billing/plans?platform=web"] = PLANS;
  get.mockClear();
  post.mockClear();
  replace.mockClear();
  leave.went.mockClear();
  window.sessionStorage.clear();
  at("/account/plan");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test("where the site may sell: a price under each plan above one's own, and Stripe's page", async () => {
  renderApp(<PlanPage />);
  expect(await screen.findByText("€9.00 a month")).toBeTruthy();
  expect(screen.getByText("€19.00 a month")).toBeTruthy();
  expect(screen.getByText(t.buy.pay)).toBeTruthy();
  // the trial is still the first thing offered; buying is the quieter button beside it
  expect(screen.getByRole("button", { name: t.try })).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: t.buy.yearly }));
  expect(await screen.findByText("€190.00 a year")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Choose Premium" }));
  await waitFor(() =>
    expect(leave.went).toHaveBeenCalledWith(
      "https://checkout.stripe.com/c/pay_1",
      "premium"
    )
  );
  expect(post).toHaveBeenCalledWith("billing/checkout", {
    tier: "premium",
    period: "year",
    platform: "web",
  });
});

test("where it may not, the three plans are there and nothing is for sale", async () => {
  world.answers["billing/plans?platform=web"] = { ...PLANS, can_buy: false };
  renderApp(<PlanPage />);
  expect(await screen.findByRole("button", { name: t.try })).toBeTruthy();
  await waitFor(() =>
    expect(get).toHaveBeenCalledWith("billing/plans?platform=web")
  );
  expect(screen.queryByText(/a month$/)).toBeNull();
  expect(screen.queryByRole("button", { name: /^Choose/ })).toBeNull();
  expect(screen.queryByText(t.buy.pay)).toBeNull();
});

test("with billing off nothing is asked about it", async () => {
  world.features = { ...world.features, billing: false };
  renderApp(<PlanPage />);
  expect(await screen.findByRole("button", { name: t.try })).toBeTruthy();
  expect(get).not.toHaveBeenCalledWith("billing/plans?platform=web");
});

test("a clinic's patient is sold nothing: the backend says so, and the page follows", async () => {
  world = patientWorld();
  world.features = { ...world.features, billing: true };
  world.answers["billing/plans?platform=web"] = { ...PLANS, can_buy: false };
  renderApp(<PlanPage />);
  await waitFor(() =>
    expect(get).toHaveBeenCalledWith("billing/plans?platform=web")
  );
  expect(screen.queryByRole("button", { name: /^Choose/ })).toBeNull();
});

test("back from a payment: the plan is asked again until it shows, and thanked for", async () => {
  window.sessionStorage.setItem("bt-plan-buying", "pro");
  at("/account/plan?outcome=success");
  vi.useFakeTimers({ toFake: ["setTimeout"], shouldAdvanceTime: true });
  renderApp(<PlanPage />);
  expect(await screen.findByText(t.buy.confirming)).toBeTruthy();
  expect(replace).toHaveBeenCalledWith("/account/plan");
  // the payment reaches the backend a moment later
  world.tier = "pro";
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
  expect(await screen.findByText("Thank you. Pro is on.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /^Choose Pro/ })).toBeNull();
});

test("a payment that takes long is said so, without a word of worry", async () => {
  at("/account/plan?outcome=success");
  vi.useFakeTimers({ toFake: ["setTimeout"], shouldAdvanceTime: true });
  renderApp(<PlanPage />);
  expect(await screen.findByText(t.buy.confirming)).toBeTruthy();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(8 * 2000 + 100);
  });
  expect(await screen.findByText(t.buy.slow)).toBeTruthy();
});

test("back without paying: nothing was bought, and it can be tried again", async () => {
  at("/account/plan?outcome=cancel");
  renderApp(<PlanPage />);
  expect(await screen.findByText(t.buy.notBought)).toBeTruthy();
  expect(replace).toHaveBeenCalledWith("/account/plan");
  expect(
    await screen.findByRole("button", { name: "Choose Pro" })
  ).toBeTruthy();
});

test("with a subscription: when it renews, and the one way to change or end it", async () => {
  world.tier = "pro";
  world.answers["billing/plans?platform=web"] = {
    ...PLANS,
    subscription: {
      tier: "pro",
      period: "month",
      status: "active",
      renews_at: "2027-01-24T10:00:00Z",
      ends_at: null,
      cancel_at_period_end: false,
    },
  };
  post.mockResolvedValueOnce({ url: "https://billing.stripe.com/p/session_1" });
  renderApp(<PlanPage />);
  expect(await screen.findByText("Pro, your subscription")).toBeTruthy();
  expect(screen.getByText(/^It renews on .*2027/)).toBeTruthy();
  // nothing else is for sale while there is one
  expect(screen.queryByRole("button", { name: /^Choose/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: t.buy.manage }));
  await waitFor(() =>
    expect(leave.went).toHaveBeenCalledWith(
      "https://billing.stripe.com/p/session_1"
    )
  );
  expect(post).toHaveBeenCalledWith("billing/portal", { platform: "web" });
});

test("a payment that did not go through is said, with where to look", async () => {
  world.tier = "pro";
  world.answers["billing/plans?platform=web"] = {
    ...PLANS,
    subscription: {
      tier: "pro",
      period: "month",
      status: "past_due",
      renews_at: null,
      ends_at: null,
      cancel_at_period_end: false,
    },
  };
  renderApp(<PlanPage />);
  expect(await screen.findByText(t.buy.pastDue)).toBeTruthy();
});

test("a plan that ends says where it comes from and until when, the date in words", async () => {
  const grant = (ends_at: string | null) => ({
    enabled: true,
    tier: "pro",
    grants: [
      { tier: "pro", source: "licence", starts_at: "2026-12-01", ends_at },
    ],
    trial_available: false,
  });
  world.answers["me/entitlements"] = grant("2027-01-31T12:00:00Z");
  const view = renderApp(<PlanPage />);
  expect(
    await screen.findByText(/^Pro from your clinic, until .*January.*2027/)
  ).toBeTruthy();
  view.unmount();
  world.answers["me/entitlements"] = grant(null);
  renderApp(<PlanPage />);
  await screen.findAllByText(/Pro/);
  expect(screen.queryByText(/from your clinic/)).toBeNull();
});

test("where a plan is asked for: one tap asks, and the page says it waits", async () => {
  const mine = {
    enabled: true,
    tier: "free",
    grants: [],
    trial_available: false,
    can_ask: true,
    request: null as unknown,
  };
  world.features = { ...world.features, billing: false };
  world.answers["me/entitlements"] = mine;
  post.mockResolvedValueOnce({
    ...mine,
    request: { tier: "premium", status: "pending" },
  } as never);
  renderApp(<PlanPage />);
  expect(
    await screen.findByRole("button", { name: "Ask for Pro" })
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Ask for Premium" }));
  expect(
    await screen.findByText("You asked for Premium. We will answer soon.")
  ).toBeTruthy();
  expect(post).toHaveBeenCalledWith("me/entitlements/request", {
    tier: "premium",
  });
  expect(screen.queryByRole("button", { name: "Ask for Premium" })).toBeNull();
});

test("a request declined is said, and may be made again", async () => {
  world.features = { ...world.features, billing: false };
  world.answers["me/entitlements"] = {
    enabled: true,
    tier: "pro",
    grants: [],
    trial_available: false,
    can_ask: true,
    request: { tier: "premium", status: "rejected" },
  };
  renderApp(<PlanPage />);
  expect(
    await screen.findByText(/could not give you Premium this time/)
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Ask for Premium" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Ask for Pro" })).toBeNull();
});
