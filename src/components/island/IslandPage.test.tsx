/** The island's page and the ways to it, alone and as a clinic's patient. */
import { cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import ProgressPage from "@/app/(app)/progress/page";
import { Me } from "@/components/me/Me";
import { makePerson } from "@/lib/landscape.fixture";
import { resetPinnedWorkspace } from "@/lib/workspace";
import {
  answer,
  newWorld,
  patientWorld,
  refusal,
  renderApp,
} from "@/test/person";
import { IslandPage } from "./IslandPage";
import { islandIsThere } from "./useIslandDoor";
import { leadsTo } from "@/test/leads";

let world = newWorld();
const get = vi.fn((path: string) =>
  // the flags of the person's own space are the environment's here
  answer(world, path.split("?")[0])
);
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (p: string) => get(p) },
}));
const replace = vi.fn();
const push = vi.fn();
const router = { replace, push, refresh: vi.fn() };
vi.mock("next/navigation", () => ({
  usePathname: () => "/island",
  useRouter: () => router,
}));
vi.mock("./scene", () => ({
  createIslandView: () => {
    throw new Error("no WebGL");
  },
}));

const { island } = makePerson({ sessions: 12, n: 60 });
const drawn = { epoch: 1, built_at: "2026-12-20T10:00:00Z", pending: false };

beforeEach(() => {
  world = newWorld();
  get.mockClear();
  replace.mockClear();
  resetPinnedWorkspace();
  localStorage.clear();
});
afterEach(cleanup);

function alone(tier: "pro" | "premium" = "premium") {
  world.tier = tier;
  world.me = { ...world.me, id: "u1", is_client: false };
  world.features.island = true;
  world.answers["landscape/status"] = drawn;
  world.answers["landscape/island"] = island;
}
function patient(there?: boolean) {
  world = patientWorld();
  world.me.id = "u2";
  world.features.island = true;
  world.answers["landscape/status"] = { ...drawn, island: there };
  world.answers["landscape/island"] = island;
  world.answers["me/progress"] = { areas: [], check: { due: false } };
}
const link = () =>
  screen
    .queryAllByRole("link")
    .find((a) => a.getAttribute("href") === "/island");

describe("the rule", () => {
  const all = {
    status: drawn,
    patient: false,
    flag: true,
    tier: "premium" as const,
  };
  test("the backend's answer decides, when it gives one", () => {
    for (const there of [true, false])
      expect(
        islandIsThere({
          ...all,
          status: { ...drawn, island: there },
          patient: true,
          flag: undefined,
          tier: "free",
        })
      ).toBe(there);
  });
  test("without one: alone, flag on, Premium, and a map", () => {
    expect(islandIsThere(all)).toBe(true);
    expect(islandIsThere({ ...all, status: undefined })).toBe(false);
    expect(islandIsThere({ ...all, patient: true })).toBe(false);
    expect(islandIsThere({ ...all, patient: undefined })).toBe(false);
    expect(islandIsThere({ ...all, flag: undefined })).toBe(false);
    expect(islandIsThere({ ...all, tier: "pro" })).toBe(false);
  });
  test("no map yet, no link, whatever else is said", () => {
    const status = { epoch: null, built_at: null, pending: true, island: true };
    expect(islandIsThere({ ...all, status })).toBe(false);
  });
});

test("on Me, for who trains alone with the headband", async () => {
  alone();
  renderApp(<Me />);
  await waitFor(() => expect(link()).toHaveTextContent("Your landscape"));
});

test("on Me and on how it is going, for a patient whose carer shares it", async () => {
  patient(true);
  const { unmount } = renderApp(<Me />);
  await waitFor(() => expect(link()).toBeDefined());
  unmount();
  renderApp(<ProgressPage />);
  await waitFor(() => expect(link()).toBeDefined());
});

test("absent, not greyed: not shared, below Premium, or the flag off", async () => {
  patient(false);
  const first = renderApp(<Me />);
  await screen.findByText("Studio Uno");
  expect(link()).toBeUndefined();
  first.unmount();

  alone("pro");
  const second = renderApp(<Me />);
  await screen.findByText("Your sessions");
  expect(link()).toBeUndefined();
  second.unmount();

  alone();
  world.features.island = false;
  get.mockClear();
  renderApp(<Me />);
  await screen.findByText("Your sessions");
  expect(link()).toBeUndefined();
  expect(get).not.toHaveBeenCalledWith("landscape/status");
});

test("the page: the island, remembered for this account", async () => {
  patient(true);
  renderApp(<IslandPage />);
  expect(await screen.findByText("Your places")).toBeInTheDocument();
  expect(localStorage.getItem("bt:island:seen:u2")).not.toBeNull();
  leadsTo(push, "Back", "/account");
});

test("before the first map the page says when the island comes up, and asks once", async () => {
  alone();
  // Premium, the flag on, no session with the headband yet: Today's shortcut leads here
  world.answers["landscape/status"] = { epoch: null, island: true };
  world.answers["landscape/island"] = refusal(409, "no_landscape");
  renderApp(<IslandPage />);
  expect(
    await screen.findByText(
      "Your island comes up after the first sessions with the headband. Come back after the next one."
    )
  ).toBeInTheDocument();
  // a refusal is an answer: nobody below the page asks it again
  await new Promise((done) => setTimeout(done, 50));
  expect(
    get.mock.calls.filter(([path]) => path === "landscape/island")
  ).toHaveLength(1);
});

test("where it is off the address leads to Today and says nothing", async () => {
  patient();
  world.answers["landscape/island"] = refusal(404, "not_found");
  renderApp(<IslandPage />);
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/today"));
  // the ways out and nothing else
  expect(screen.getByRole("main")).toHaveTextContent(/^BackToday$/);
});
