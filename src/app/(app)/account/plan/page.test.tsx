/** Your plan, where payment is on: prices, the way to Stripe's page, and the way back. */
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../../../messages/en.json";
import { answer, newWorld, refusal, renderApp } from "@/test/person";
import PlanPage from "./page";

let world = newWorld();
const get = vi.fn((path: string) => answer(world, path));
const post = vi.fn(async (path: string, body?: unknown): Promise<unknown> => {
  void path;
  void body;
  return {};
});
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => get(p),
    post: (p: string, b?: unknown) => post(p, b),
  },
}));
const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  usePathname: () => "/account/plan",
  useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search),
}));

const p = en.app.me.plan;
const PLANS = "billing/plans?platform=web";
const CHECKOUT = "https://checkout.stripe.test/c/cs_1";
const PORTAL = "https://billing.stripe.test/p/bps_1";
const assign = vi.fn();

const offer = (over: Record<string, unknown> = {}) => ({
  enabled: true,
  can_buy: true,
  plans: [
    { tier: "pro", period: "month", amount: 990, currency: "eur" },
    { tier: "pro", period: "year", amount: 9900, currency: "eur" },
    { tier: "premium", period: "month", amount: 1990, currency: "eur" },
  ],
  subscription: null,
  ...over,
});

const subscribed = (over: Record<string, unknown> = {}) => ({
  tier: "pro",
  period: "month",
  status: "active",
  renews_at: "2027-01-24T10:00:00Z",
  ends_at: null,
  cancel_at_period_end: false,
  ...over,
});

const button = (name: string) => screen.getByRole("button", { name });
const noButton = (name: string) => screen.queryByRole("button", { name });
const choose = (tier: string) => p.choose.replace("{tier}", tier);

beforeEach(() => {
  world = newWorld();
  world.features.billing = true;
  world.answers[PLANS] = offer();
  search = "";
  get.mockClear();
  post.mockReset().mockResolvedValue({});
  replace.mockClear();
  assign.mockClear();
  vi.stubGlobal("location", { ...window.location, assign });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (globalThis as { Capacitor?: unknown }).Capacitor;
});

test("with payment off the page asks for no prices and offers none", async () => {
  world.features.billing = false;
  renderApp(<PlanPage />);
  expect(await screen.findByRole("button", { name: p.try })).toBeTruthy();
  expect(noButton(choose("Pro"))).toBeNull();
  expect(screen.queryByText(p.pay)).toBeNull();
  expect(get).not.toHaveBeenCalledWith(PLANS);
});

test("each plan above the person's own carries its price and a button", async () => {
  renderApp(<PlanPage />);
  expect(await screen.findByText("€9.90 a month")).toBeTruthy();
  expect(screen.getByText("€19.90 a month")).toBeTruthy();
  expect(button(choose("Pro"))).toBeTruthy();
  expect(button(choose("Premium"))).toBeTruthy();
  // the trial stays the first thing offered, and Free is never sold
  expect(button(p.try)).toBeTruthy();
  expect(noButton(choose("Free"))).toBeNull();
  expect(screen.getByText(p.pay)).toBeTruthy();
});

test("choosing a plan asks for Stripe's page and leaves for it", async () => {
  post.mockResolvedValue({ url: CHECKOUT });
  renderApp(<PlanPage />);
  fireEvent.click(await screen.findByRole("button", { name: choose("Pro") }));
  await waitFor(() => expect(assign).toHaveBeenCalledWith(CHECKOUT));
  expect(post).toHaveBeenCalledWith("billing/checkout", {
    tier: "pro",
    period: "month",
    platform: "web",
  });
  expect(screen.getByText(p.leaving)).toBeTruthy();
  // nothing else can be started on the way out
  expect(button(choose("Premium"))).toHaveProperty("disabled", true);
  expect(button(p.try)).toHaveProperty("disabled", true);
});

test("paying by the year: its price, and the monthly one where there is no other", async () => {
  post.mockResolvedValue({ url: CHECKOUT });
  renderApp(<PlanPage />);
  fireEvent.click(await screen.findByRole("radio", { name: p.yearly }));
  expect(screen.getByText("€99.00 a year")).toBeTruthy();
  expect(screen.getByText("€19.90 a month")).toBeTruthy();
  fireEvent.click(button(choose("Pro")));
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith("billing/checkout", {
      tier: "pro",
      period: "year",
      platform: "web",
    })
  );
});

test("with one period on sale there is nothing to choose between", async () => {
  world.answers[PLANS] = offer({
    plans: [{ tier: "pro", period: "month", amount: 990, currency: "eur" }],
  });
  renderApp(<PlanPage />);
  expect(await screen.findByText("€9.90 a month")).toBeTruthy();
  expect(screen.queryByRole("radio")).toBeNull();
  expect(noButton(choose("Premium"))).toBeNull();
});

test("on Pro, only Premium is on sale", async () => {
  world.tier = "pro";
  world.trial = false;
  renderApp(<PlanPage />);
  expect(
    await screen.findByRole("button", { name: choose("Premium") })
  ).toBeTruthy();
  expect(noButton(choose("Pro"))).toBeNull();
});

test("where this account may not buy, no price is shown", async () => {
  world.answers[PLANS] = offer({ can_buy: false });
  renderApp(<PlanPage />);
  expect(await screen.findByRole("button", { name: p.try })).toBeTruthy();
  await waitFor(() => expect(get).toHaveBeenCalledWith(PLANS));
  expect(screen.queryByText("€9.90 a month")).toBeNull();
  expect(noButton(choose("Pro"))).toBeNull();
});

test("a refusal is said in words, and the buttons work again", async () => {
  post.mockRejectedValue(refusal(409, "already_subscribed"));
  renderApp(<PlanPage />);
  fireEvent.click(await screen.findByRole("button", { name: choose("Pro") }));
  expect(await screen.findByText(en.errors.already_subscribed)).toBeTruthy();
  expect(assign).not.toHaveBeenCalled();
  expect(button(choose("Pro"))).toHaveProperty("disabled", false);
});

test("an address that is no web page is not opened", async () => {
  post.mockResolvedValue({ url: "javascript:alert(1)" });
  renderApp(<PlanPage />);
  fireEvent.click(await screen.findByRole("button", { name: choose("Pro") }));
  expect(await screen.findByText(en.errors.unknown)).toBeTruthy();
  expect(assign).not.toHaveBeenCalled();
});

test("back from a payment: the page waits for it, then says thank you", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  search = "outcome=success";
  renderApp(<PlanPage />);
  expect(await screen.findByText(p.confirming)).toBeTruthy();
  // the outcome leaves the address, so a reload thanks nobody twice
  expect(replace).toHaveBeenCalledWith("/account/plan");
  expect(
    await screen.findByRole("button", { name: choose("Pro") })
  ).toHaveProperty("disabled", true);

  // Stripe has told the backend
  world.tier = "pro";
  world.trial = false;
  world.answers[PLANS] = offer({ subscription: subscribed() });
  get.mockClear();
  await act(() => vi.advanceTimersByTimeAsync(2100));
  expect(
    await screen.findByText(p.bought.replace("{tier}", "Pro"))
  ).toBeTruthy();
  expect(screen.queryByText(p.confirming)).toBeNull();
  // every page that depends on the plan asks again
  await waitFor(() => expect(get).toHaveBeenCalledWith("me/entitlements"));
  expect(
    screen.getByText(p.subscription.replace("{tier}", "Pro"))
  ).toBeTruthy();

  // and the asking stops
  get.mockClear();
  await act(() => vi.advanceTimersByTimeAsync(10_000));
  expect(get).not.toHaveBeenCalledWith(PLANS);
});

test("a payment that takes long: the page says so and stops asking", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  search = "outcome=success";
  renderApp(<PlanPage />);
  expect(await screen.findByText(p.confirming)).toBeTruthy();
  await act(() => vi.advanceTimersByTimeAsync(16_100));
  expect(await screen.findByText(p.slow)).toBeTruthy();
  expect(screen.queryByText(p.confirming)).toBeNull();
  expect(get.mock.calls.filter(([path]) => path === PLANS).length).toBeLessThan(
    11
  );
  get.mockClear();
  await act(() => vi.advanceTimersByTimeAsync(10_000));
  expect(get).not.toHaveBeenCalledWith(PLANS);
  // the plans can be chosen again
  expect(button(choose("Pro"))).toHaveProperty("disabled", false);
});

test("back without paying: nothing was bought, and nothing is pressed", async () => {
  search = "outcome=cancel";
  renderApp(<PlanPage />);
  expect(await screen.findByText(p.notBought)).toBeTruthy();
  expect(replace).toHaveBeenCalledWith("/account/plan");
  expect(
    await screen.findByRole("button", { name: choose("Pro") })
  ).toBeTruthy();
});

test("an outcome nobody sends changes nothing", async () => {
  search = "outcome=paid";
  renderApp(<PlanPage />);
  expect(
    await screen.findByRole("button", { name: choose("Pro") })
  ).toBeTruthy();
  expect(replace).not.toHaveBeenCalled();
  expect(screen.queryByText(p.confirming)).toBeNull();
});

test("a subscription: when it renews, and the way to change or end it", async () => {
  world.tier = "pro";
  world.trial = false;
  world.answers["me/entitlements"] = {
    enabled: true,
    tier: "pro",
    trial_available: false,
    grants: [
      {
        id: "g1",
        tier: "pro",
        source: "stripe",
        starts_at: "2026-12-24T10:00:00Z",
        ends_at: "2027-01-27T10:00:00Z",
      },
    ],
  };
  world.answers[PLANS] = offer({ subscription: subscribed() });
  post.mockResolvedValue({ url: PORTAL });
  renderApp(<PlanPage />);
  expect(
    await screen.findByText(p.subscription.replace("{tier}", "Pro"))
  ).toBeTruthy();
  expect(screen.getByText(/It renews on .*24.*2027/)).toBeTruthy();
  // said once: the grant behind it is not repeated under the plan's name
  expect(screen.queryByText(/until/)).toBeNull();
  // a second plan is not sold beside the first: it is changed on Stripe's page
  expect(noButton(choose("Premium"))).toBeNull();
  expect(screen.queryByRole("radio")).toBeNull();
  fireEvent.click(button(p.manage));
  await waitFor(() => expect(assign).toHaveBeenCalledWith(PORTAL));
  expect(post).toHaveBeenCalledWith("billing/portal", { platform: "web" });
});

test("a subscription that was ended says until when it lasts", async () => {
  world.tier = "pro";
  world.answers[PLANS] = offer({
    subscription: subscribed({
      cancel_at_period_end: true,
      renews_at: null,
      ends_at: "2027-01-24T10:00:00Z",
    }),
  });
  renderApp(<PlanPage />);
  expect(await screen.findByText(/It ends on .*24.*2027/)).toBeTruthy();
});

test("a payment that did not go through is said at once", async () => {
  world.tier = "pro";
  world.answers[PLANS] = offer({
    subscription: subscribed({ status: "past_due", renews_at: null }),
  });
  renderApp(<PlanPage />);
  expect((await screen.findByRole("alert")).textContent).toContain(p.pastDue);
  expect(button(p.manage)).toBeTruthy();
});

test("back from Stripe's own page of the plan: the address is cleaned, no more", async () => {
  search = "outcome=portal";
  world.tier = "pro";
  world.answers[PLANS] = offer({ subscription: subscribed() });
  renderApp(<PlanPage />);
  expect(
    await screen.findByText(p.subscription.replace("{tier}", "Pro"))
  ).toBeTruthy();
  expect(replace).toHaveBeenCalledWith("/account/plan");
  expect(screen.queryByText(p.bought.replace("{tier}", "Pro"))).toBeNull();
});

test("inside the native shell nothing is sold and no page of Stripe's is opened", async () => {
  (globalThis as { Capacitor?: unknown }).Capacitor = {
    isNativePlatform: () => true,
  };
  renderApp(<PlanPage />);
  expect(await screen.findByRole("button", { name: p.try })).toBeTruthy();
  await waitFor(() => expect(get).toHaveBeenCalledWith(PLANS));
  expect(noButton(choose("Pro"))).toBeNull();
  expect(screen.queryByText(p.pay)).toBeNull();
});

test("inside the native shell a plan bought on the website is shown, with where to change it", async () => {
  (globalThis as { Capacitor?: unknown }).Capacitor = {
    isNativePlatform: () => true,
  };
  world.tier = "pro";
  world.answers[PLANS] = offer({ subscription: subscribed() });
  renderApp(<PlanPage />);
  expect(
    await screen.findByText(p.subscription.replace("{tier}", "Pro"))
  ).toBeTruthy();
  expect(screen.getByText(new RegExp(p.manageOnSite))).toBeTruthy();
  expect(noButton(p.manage)).toBeNull();
});

test("in Italian the prices are written the Italian way", async () => {
  renderApp(<PlanPage />, "it");
  expect(await screen.findByText(/^9,90\s€ al mese$/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Scegli Premium" })).toBeTruthy();
});
