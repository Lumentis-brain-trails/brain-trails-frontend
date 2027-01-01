/** The admin's numbers: what they say, against what, and what they leave to the reader. */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { IntlEn } from "@/i18n/testing";
import type { AdminNumbers } from "@/lib/adminNumbers";
import { ApiRequestError } from "@/lib/api";
import { Numbers } from "./Numbers";

const get = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (path: string) => get(path) },
}));

let people = true;
let since: string | null = "2026-12-20";

/** `days` days up to the 25th of December, with everything on the third of them. */
function numbers(days: number): AdminNumbers {
  const day = (i: number) =>
    new Date(Date.UTC(2026, 11, 25 - (days - 1 - i)))
      .toISOString()
      .slice(0, 10);
  const none = { signups: 0, downloads: 0, active_people: 0 };
  return {
    days,
    from: day(0),
    to: day(days - 1),
    totals: {
      accounts: 1214,
      active_accounts: 1190,
      waiting: 4,
      tiers: { free: 1100, pro: 100, premium: 14 },
      sessions: 640,
      rounds: 5120,
      recordings: 31,
      downloads: 9,
      downloads_since: since,
    },
    period: {
      signups: 12,
      downloads: 9,
      active_people: 20,
      sessions: 40,
      rounds: 300,
      recordings: 2,
      minutes: 14.5,
    },
    before: {
      signups: 7,
      downloads: 0,
      active_people: 25,
      sessions: 40,
      rounds: 10,
      recordings: 0,
      minutes: 0,
    },
    per_day: Array.from({ length: days }, (_, i) => ({
      day: day(i),
      ...(i === 2 ? { signups: 12, downloads: 9, active_people: 20 } : none),
      sessions: i === 2 ? 40 : 0,
      rounds: i === 2 ? 300 : 0,
    })),
    downloads_by_version: [
      {
        platform: "android",
        version: "0.5.4",
        count: 9,
        last_at: "2026-12-25T10:00:00Z",
      },
    ],
    most_played: [
      { slug: "cucina", title: { en: "The kitchen" }, rounds: 90, people: 1 },
    ],
  };
}

beforeEach(() => {
  people = true;
  since = "2026-12-20";
  get.mockImplementation(async (path: string) =>
    path === "config"
      ? { features: { people_overview: people } }
      : numbers(Number(new URLSearchParams(path.split("?")[1]).get("days")))
  );
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function open() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <IntlEn>
      <QueryClientProvider client={client}>
        <Numbers />
      </QueryClientProvider>
    </IntlEn>
  );
}
const figure = async (name: string) =>
  (await screen.findByText(name, { selector: "dt" })).parentElement!;

test("each figure says how many, more or fewer than before, and how many in all", async () => {
  open();
  const signups = await figure("Sign-ups");
  expect(signups.textContent).toContain("12");
  expect(signups.textContent).toContain("5 more than in the 30 days before");
  expect(signups.textContent).toContain("1,214 in all");
  expect((await figure("People active")).textContent).toContain(
    "5 fewer than in the 30 days before"
  );
  expect((await figure("Sessions")).textContent).toContain(
    "As many as in the 30 days before"
  );
  expect(
    screen.getByText(/Administrators' own sessions and games are left out/)
  ).toBeTruthy();
});

test("downloads that were not counted before are not compared, and it is said since when", async () => {
  open();
  expect((await figure("App downloads")).textContent).not.toContain("before");
  expect(
    screen.getByText(/counted only since December 20|only since 20 December/)
  ).toBeTruthy();
  cleanup();
  since = null;
  open();
  expect(await screen.findByText(/none so far/)).toBeTruthy();
  cleanup();
  since = "2026-01-01";
  open();
  expect((await figure("App downloads")).textContent).toContain(
    "9 more than in the 30 days before"
  );
  expect(screen.queryByText(/counted only since/)).toBeNull();
});

test("the period is switched, and each day of it is a bar that says itself", async () => {
  open();
  await figure("Sign-ups");
  fireEvent.click(screen.getByRole("radio", { name: "7 days" }));
  await waitFor(() => expect(get).toHaveBeenCalledWith("admin/numbers?days=7"));
  const chart = await waitFor(() => {
    const found = screen.getByRole("group", { name: "Sign-ups a day" });
    expect(found.querySelectorAll("[data-day]")).toHaveLength(7);
    return found;
  });
  const card = chart.parentElement!;
  expect(card.textContent).toMatch(/Highest day, .*21.*: 12 sign-ups/);
  // the arrows start from the edge they come from
  fireEvent.keyDown(chart, { key: "ArrowLeft" });
  expect(card.textContent).toMatch(/25.*: 0 sign-ups/);
  fireEvent.pointerDown(chart.querySelectorAll("[data-day]")[2]);
  expect(card.textContent).toMatch(/21.*: 12 sign-ups/);
  // and the same numbers as a table
  const table = screen.getByRole("table", { hidden: true });
  expect(within(table).getAllByRole("row", { hidden: true })).toHaveLength(8);
});

test("versions, games and plans are listed; who they are is a page away where it is on", async () => {
  open();
  await figure("Sign-ups");
  expect(screen.getByText("Android 0.5.4")).toBeTruthy();
  expect(screen.getByText("The kitchen")).toBeTruthy();
  expect(screen.getByText("by 1 person")).toBeTruthy();
  expect(screen.getByText("Premium")).toBeTruthy();
  const who = await screen.findAllByRole("link", { name: /See who/ });
  expect(new Set(who.map((a) => a.getAttribute("href")))).toEqual(
    new Set(["/admin/people"])
  );
  cleanup();
  people = false;
  open();
  await figure("Sign-ups");
  expect(screen.queryByRole("link", { name: /See who/ })).toBeNull();
});

test("a failure is an error, a backend without the numbers is not", async () => {
  get.mockImplementation(async (path: string) => {
    if (path === "config") return { features: {} };
    throw new ApiRequestError(404, { code: "not_found", message: "x" });
  });
  open();
  expect(await screen.findByText(/not here yet/)).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});
