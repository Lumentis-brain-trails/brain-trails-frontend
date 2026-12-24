import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { IntlEn } from "@/i18n/testing";
import { ToastProvider } from "@/components/Toast";
import type { MyEntitlements } from "@/lib/entitlements";
import { PlanCard } from "./PlanCard";

const get = vi.fn();
const post = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => get(p),
    post: (p: string, b?: unknown) => post(p, b),
  },
}));

const free: MyEntitlements = {
  enabled: true,
  tier: "free",
  grants: [],
  trial_available: true,
};

function renderCard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <IntlEn>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <PlanCard />
        </ToastProvider>
      </QueryClientProvider>
    </IntlEn>
  );
}

beforeEach(() => {
  get.mockReset();
  post.mockReset();
});
afterEach(() => cleanup());

test("a Free person sees their plan and can start the trial once", async () => {
  const pro: MyEntitlements = {
    enabled: true,
    tier: "pro",
    grants: [
      {
        id: "g1",
        tier: "pro",
        source: "self_trial",
        starts_at: "2026-12-08T10:00:00Z",
        ends_at: "2027-01-07T10:00:00Z",
      },
    ],
    trial_available: false,
  };
  get.mockResolvedValue(free);
  post.mockImplementation(() => {
    get.mockResolvedValue(pro);
    return Promise.resolve(pro);
  });
  renderCard();
  expect(await screen.findByText("Free")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Start the trial" }));
  expect(await screen.findByText("Pro trial")).toBeTruthy();
  expect(post).toHaveBeenCalledWith("me/entitlements/trial", undefined);
  expect(screen.queryByRole("button", { name: "Start the trial" })).toBeNull();
});

test("nothing shows while tiers are off", async () => {
  get.mockResolvedValue({ ...free, enabled: false, tier: "premium" });
  const view = renderCard();
  await new Promise((r) => setTimeout(r, 0));
  expect(view.container.textContent).toBe("");
});
