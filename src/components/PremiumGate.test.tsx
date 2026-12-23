import { act, cleanup, render, screen } from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import messages from "../../messages/en.json";
import { PremiumGate } from "./PremiumGate";
import { ApiRequestError } from "@/lib/api";
import { isPremiumPath } from "@/lib/entitlements";

const pathname = vi.fn(() => "/recordings");
vi.mock("next/navigation", () => ({
  usePathname: () => pathname(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const state: { workspace: { id: string; kind: string } | undefined } = {
  workspace: { id: "w0", kind: "personal" },
};
vi.mock("@/lib/workspace", async (orig) => ({
  ...(await orig<typeof import("@/lib/workspace")>()),
  useCurrentWorkspace: () => state.workspace,
}));

const get = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (p: string) => get(p) },
}));

type Tier = "free" | "pro" | "premium";

function backend(tier: Tier, features: Record<string, boolean>) {
  get.mockImplementation(async (path: string) => {
    if (path === "config") return { features };
    if (path === "me/entitlements")
      return { enabled: true, tier, grants: [], trial_available: false };
    if (path === "recordings")
      throw new ApiRequestError(403, {
        code: "tier_required",
        message: "premium needed",
      });
    return [];
  });
}

/** A page that asks for its list and shows it. */
function Page() {
  const list = useQuery({
    queryKey: ["recordings"],
    queryFn: () => get("recordings"),
  });
  return <p>{list.isError ? "the page's error" : "the page"}</p>;
}

function renderAt(path: string) {
  pathname.mockReturnValue(path);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={client}>
        <PremiumGate>
          <Page />
        </PremiumGate>
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
}

const ON = { entitlements: true };
const CARD = messages.plan.premiumOnly.title;
const settle = () => act(() => new Promise((r) => setTimeout(r, 0)));

afterEach(cleanup);
beforeEach(() => {
  get.mockReset();
  state.workspace = { id: "w0", kind: "personal" };
});

test("the Premium sections are the headband's, subpaths included", () => {
  for (const p of [
    "/protocols",
    "/protocols/abc/run",
    "/media",
    "/recordings/r1/review",
    "/landscape",
    "/neurofeedback",
  ])
    expect(isPremiumPath(p)).toBe(true);
  for (const p of ["/home", "/exercises", "/account", "/mediation", "/today"])
    expect(isPremiumPath(p)).toBe(false);
});

test.each([
  ["free", "/recordings/r1"],
  ["pro", "/protocols"],
  ["free", "/media"],
  ["pro", "/landscape"],
] as const)(
  "%s on a typed %s gets the Premium card and the way home",
  async (tier, path) => {
    backend(tier, ON);
    renderAt(path);
    expect(await screen.findByText(CARD)).toBeTruthy();
    expect(screen.getByText(messages.errors.tier_required)).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: messages.plan.premiumOnly.home })
        .getAttribute("href")
    ).toBe("/today");
    expect(
      screen
        .getByRole("link", { name: messages.plan.premiumOnly.plan })
        .getAttribute("href")
    ).toBe("/account");
    expect(screen.queryByText("the page")).toBeNull();
  }
);

test("Premium opens the page", async () => {
  get.mockImplementation(async (path: string) =>
    path === "config"
      ? { features: ON }
      : path === "me/entitlements"
        ? { enabled: true, tier: "premium", grants: [], trial_available: false }
        : []
  );
  renderAt("/recordings");
  expect(await screen.findByText("the page")).toBeTruthy();
  await settle();
  expect(screen.queryByText(CARD)).toBeNull();
});

test("a page outside the Premium sections opens on every tier", async () => {
  backend("free", ON);
  renderAt("/exercises");
  await settle();
  await settle();
  expect(screen.queryByText(CARD)).toBeNull();
  expect(screen.getByText(/the page/)).toBeTruthy();
});

test("a clinic's workspace is never gated by the person's own tier", async () => {
  state.workspace = { id: "c", kind: "practice" };
  get.mockImplementation(async (path: string) =>
    path === "config"
      ? { features: ON }
      : path === "me/entitlements"
        ? { enabled: true, tier: "free", grants: [], trial_available: false }
        : []
  );
  renderAt("/protocols");
  expect(await screen.findByText("the page")).toBeTruthy();
  await settle();
  expect(screen.queryByText(CARD)).toBeNull();
});

test("with the entitlements flag off everyone is Premium, and no tier is asked", async () => {
  get.mockImplementation(async (path: string) =>
    path === "config" ? { features: {} } : []
  );
  renderAt("/landscape");
  expect(await screen.findByText("the page")).toBeTruthy();
  await settle();
  expect(screen.queryByText(CARD)).toBeNull();
  expect(get).not.toHaveBeenCalledWith("me/entitlements");
});

test("the backend's 403 tier_required on a gated page shows the same card", async () => {
  // the tier said Premium a minute ago; the backend knows better now
  backend("premium", ON);
  renderAt("/recordings");
  expect(await screen.findByText(CARD)).toBeTruthy();
  expect(screen.queryByText("the page's error")).toBeNull();
});
