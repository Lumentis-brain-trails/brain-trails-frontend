import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import { answer, newWorld, renderApp } from "@/test/person";
import { resetReports } from "@/lib/clientErrors";
import { GlassShell } from "@/components/shell/GlassShell";
import PageError from "./error";

const world = newWorld();
/** The service takes for ever to say what this person has. */
const asks = { unanswered: false };
const post = vi.fn(async (...sent: unknown[]) => void sent);
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) =>
      asks.unanswered && /entitlements|program/.test(p)
        ? new Promise(() => {})
        : answer(world, p),
    post: (...a: unknown[]) => post(...a),
  },
}));
let surface = "glass";
vi.mock("@/lib/surface", async (orig) => ({
  ...(await orig<typeof import("@/lib/surface")>()),
  useSurface: () => surface,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/account/sessions/s1",
  useParams: () => ({ id: "s1" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

beforeEach(() => {
  surface = "glass";
  resetReports();
  post.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("a page that breaks says so in its place, among the places, and tries again", async () => {
  const reset = vi.fn();
  renderApp(
    <GlassShell surface="glass">
      <PageError error={new Error("boom")} reset={reset} />
    </GlassShell>
  );
  expect(await screen.findByText(en.app.broken.title)).toBeTruthy();
  expect(screen.getByRole("navigation")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: en.app.broken.again }));
  expect(reset).toHaveBeenCalledTimes(1);
  // told once, by the page's pattern: no address
  const told = post.mock.calls.filter(([path]) => path === "client-errors");
  expect(told).toHaveLength(1);
  expect(told[0][1]).toMatchObject({
    page: "/account/sessions/[id]",
    message: "boom",
  });
});

test("on the working side it is the site's own error page", () => {
  surface = "desk";
  renderApp(<PageError error={new Error("boom")} reset={vi.fn()} />);
  expect(screen.queryByText(en.app.broken.title)).toBeNull();
});

test("a service that does not answer still leaves the places everybody has", async () => {
  asks.unanswered = true;
  renderApp(
    <GlassShell surface="glass">
      <PageError error={new Error("boom")} reset={vi.fn()} />
    </GlassShell>
  );
  const bar = await screen.findByRole("navigation", {}, { timeout: 4000 });
  const names = within(bar)
    .getAllByRole("link")
    .map((link) => link.textContent);
  expect(names).toContain(en.app.places.today);
  expect(names).toContain(en.app.places.me);
  expect(names).not.toContain(en.app.places.path);
  asks.unanswered = false;
});
