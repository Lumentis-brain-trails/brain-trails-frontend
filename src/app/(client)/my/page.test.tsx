import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import messages from "../../../../messages/en.json";
import MyPage from "./page";

const get = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (p: string) => get(p) },
}));

afterEach(() => {
  cleanup();
  get.mockReset();
});

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={client}>
        <MyPage />
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
}

test("a card per assignment with Play, past runs as a plain list", async () => {
  get.mockImplementation(async (path: string) =>
    path.startsWith("me/assignments")
      ? [
          {
            id: "a1",
            protocol_id: "p1",
            title: "Breathe",
            slug: "breathe",
            visibility: "workspace",
            summary: "Slow breathing",
            cover_url: null,
            est_duration_s: 300,
            organisation: "Studio Uno",
            runs_allowed: 3,
            runs_done: 1,
            due_at: "2020-01-01T12:00:00Z",
            note: "Evenings",
            created_at: "2019-12-01T00:00:00Z",
          },
        ]
      : [
          {
            id: "s1",
            title: "Breathe",
            slug: "breathe",
            visibility: "workspace",
            status: "aborted",
            started_at: "2019-12-02T10:00:00Z",
            ended_at: null,
          },
        ]
  );
  renderPage();
  expect(await screen.findByText("From Studio Uno")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Play" }).getAttribute("href")).toBe(
    "/my/run/a1"
  );
  expect(screen.getByText(/About 5 minutes/)).toBeTruthy();
  expect(screen.getByText(/2 sessions left/)).toBeTruthy();
  expect(screen.getByText("Evenings")).toBeTruthy();
  // a passed date is said kindly
  expect(screen.getByText(/you can still do it/)).toBeTruthy();
  expect(await screen.findByText("Stopped")).toBeTruthy();
});

test("nothing assigned says so", async () => {
  get.mockResolvedValue([]);
  renderPage();
  expect(await screen.findByText("Nothing to do right now")).toBeTruthy();
  expect(await screen.findByText("None yet.")).toBeTruthy();
});

// --- the Free and Pro screens (plan V5 C3) ---------------------------------------------

const PROGRAM = {
  enrolment_id: "e1",
  program: "calm-path",
  program_title: { en: "The calm path" },
  source: "carer",
  starts_on: "2026-12-01",
  stage: "core",
  week: 1,
  weeks_total: 8,
  rhythm: { due: 2, done: 0, days: [] },
  week_complete: false,
  weeks_trained: 0,
  sessions_done: 0,
  last_session_on: null,
  next_booster_week: null,
  path: [{ week: 1, stage: "core", starts_on: "2026-12-01", due: 2, done: 0 }],
  organisation: "Clinica Sole",
  today: {
    index: 0,
    minutes: 10,
    slots: [
      {
        exercise: "flock",
        role: "core",
        minutes: 10,
        available: true,
        version: "2.0.0",
        title: { en: "The flock" },
        level: 5,
        level_source: "target",
      },
    ],
  },
  messages: [
    {
      id: "m1",
      organisation: "Clinica Sole",
      body: "See you on Thursday.",
      created_at: "2026-12-07T10:00:00Z",
    },
  ],
};

async function backend(
  tier: "free" | "pro",
  program: unknown | { status: number; code: string }
) {
  const { ApiRequestError } = await import("@/lib/api");
  get.mockImplementation(async (path: string) => {
    if (path === "config")
      return {
        features: { exercises: true, entitlements: true, programs: true },
      };
    if (path === "me/entitlements")
      return { enabled: true, tier, grants: [], trial_available: false };
    if (path === "me/program") {
      const p = program as { status?: number; code?: string };
      if (p.status)
        throw new ApiRequestError(p.status, {
          code: p.code!,
          message: p.code!,
        });
      return program;
    }
    if (path.startsWith("me/sessions"))
      return [
        {
          id: "s1",
          title: "Breathe",
          slug: "breathe",
          visibility: "workspace",
          status: "done",
          started_at: "2019-12-02T10:00:00Z",
          ended_at: null,
        },
      ];
    return [];
  });
}

test("a clinic's patient on Free gets their carer's program and no history", async () => {
  await backend("free", PROGRAM);
  renderPage();
  expect(await screen.findByText("From Clinica Sole")).toBeTruthy();
  expect(screen.getByText("See you on Thursday.")).toBeTruthy();
  // the carer's target is said in words; the session's plan carries it (V5-0007)
  expect(screen.getByText(/starts where your carer chose/)).toBeTruthy();
  // one tap starts today's session, in the client's own shell
  const links = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
  expect(
    screen
      .getByRole("link", { name: messages.training.program.start })
      .getAttribute("href")
  ).toBe("/my/today");
  // no exercise of the session opens on its own any more
  expect(links.filter((href) => href?.startsWith("/my/exercises"))).toEqual([]);
  expect(screen.queryByText(messages.my.past)).toBeNull();
  expect(get).not.toHaveBeenCalledWith("me/sessions?limit=50");
});

test("a clinic's patient on Pro gets the program and their past sessions", async () => {
  await backend("pro", PROGRAM);
  renderPage();
  expect(await screen.findByText("From Clinica Sole")).toBeTruthy();
  expect(await screen.findByText(messages.my.past)).toBeTruthy();
  expect(await screen.findByText("Completed")).toBeTruthy();
});

test("a client not enrolled yet is told their carer will set it up", async () => {
  await backend("pro", { status: 404, code: "no_program" });
  renderPage();
  expect(await screen.findByText(messages.my.programWaiting)).toBeTruthy();
  expect(screen.queryByText(messages.training.program.today)).toBeNull();
});

test("Free without a carer's program: assignments as before, no history", async () => {
  await backend("free", { status: 403, code: "tier_required" });
  renderPage();
  expect(await screen.findByText(messages.my.empty)).toBeTruthy();
  await new Promise((r) => setTimeout(r, 0));
  expect(screen.queryByText(messages.training.program.today)).toBeNull();
  expect(screen.queryByText(messages.my.past)).toBeNull();
  expect(get).not.toHaveBeenCalledWith("me/sessions?limit=50");
});
