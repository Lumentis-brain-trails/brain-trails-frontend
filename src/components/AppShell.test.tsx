import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import messages from "../../messages/en.json";
import { AppScreen } from "@/components/shell/GlassShell";
import { AppShell } from "./AppShell";
import { isCurrentSection, sectionsFor } from "@/components/shell/sections";
import { SELECTED_WORKSPACE_KEY, resetPinnedWorkspace } from "@/lib/workspace";
import { LANDSCAPE_SEEN_KEY } from "@/lib/landscapeStatus";
import { useFocusMode } from "@/lib/focus";

const pathname = vi.fn(() => "/");
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => pathname(),
  useRouter: () => ({ push: vi.fn(), replace }),
}));
const me = vi.fn(async (): Promise<Record<string, unknown>> => ({
  email: "ada@lab.org",
  role: "user",
}));
const landscapeStatus = vi.fn(async () => ({
  epoch: null as number | null,
  built_at: null,
  pending: false,
}));
const features = vi.fn(async () => ({
  features: {} as Record<string, boolean>,
}));
const workspaces = vi.fn(async () => [
  {
    id: "p",
    kind: "personal",
    name: "Personal",
    status: "active",
    relations: ["owner"],
  },
]);
const entitlements = vi.fn(async () => ({
  enabled: true,
  tier: "premium" as "free" | "pro" | "premium",
  grants: [],
  trial_available: false,
}));
const program = vi.fn(async (): Promise<unknown> => {
  const { ApiRequestError } = await import("@/lib/api");
  throw new ApiRequestError(403, { code: "tier_required", message: "" });
});
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (path: string) =>
      path === "landscape/status"
        ? landscapeStatus()
        : path === "config"
          ? features()
          : path === "workspaces"
            ? workspaces()
            : path === "me/program"
              ? program()
              : path === "me/entitlements"
                ? entitlements()
                : me(),
    logout: async () => {},
  },
}));

function renderAt(path: string, page: React.ReactNode = <p>page</p>) {
  pathname.mockReturnValue(path);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={client}>
        <AppShell>{page}</AppShell>
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
}

// Vitest runs without globals here, so React Testing Library's own cleanup
// hook is never registered and renders would stack up.
afterEach(cleanup);
beforeEach(() => {
  window.localStorage.clear();
  resetPinnedWorkspace();
  document.documentElement.dataset.theme = "light";
});

const current = () =>
  screen
    .getAllByRole("link")
    .filter((a) => a.getAttribute("aria-current") === "page")
    .map((a) => a.textContent);

test("a section owns its subpaths, not every href it starts with", () => {
  expect(isCurrentSection("/recordings", "/media")).toBe(false);
  expect(isCurrentSection("/media", "/media")).toBe(true);
  expect(isCurrentSection("/recordings/abc", "/recordings")).toBe(true);
});

test("marks only the section being viewed", () => {
  renderAt("/recordings/abc-123");
  expect(current()).toEqual(["Recordings"]);
});

test("shows Admin only to administrators", async () => {
  me.mockResolvedValueOnce({ email: "root@lab.org", role: "admin" });
  renderAt("/admin");
  expect(await screen.findByRole("link", { name: "Admin" })).toBeTruthy();
  expect(current()).toEqual(["Admin"]);
});

test("the appearance switch flips the document theme and remembers it", async () => {
  renderAt("/home");
  fireEvent.click(screen.getByRole("button", { name: "Dark appearance" }));
  await act(() => Promise.resolve());
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(window.localStorage.getItem("bt-theme")).toBe("dark");
  expect(screen.getByRole("button", { name: "Light appearance" })).toBeTruthy();
});

test("the drawer opens from the top bar and closes on Escape", () => {
  renderAt("/home");
  const aside = screen.getByRole("complementary", { name: "Sections" });
  expect(aside.dataset.open).toBe("false");
  fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
  expect(aside.dataset.open).toBe("true");
  fireEvent.keyDown(window, { key: "Escape" });
  expect(aside.dataset.open).toBe("false");
});

test("the Brain Landscape is marked when its map was redrawn since last seen", async () => {
  landscapeStatus.mockResolvedValue({
    epoch: 2,
    built_at: null,
    pending: false,
  });
  renderAt("/home");
  expect(
    await screen.findByRole("link", { name: "Brain Landscape · Redrawn" })
  ).toBeTruthy();
  cleanup();

  window.localStorage.setItem(LANDSCAPE_SEEN_KEY, "2");
  renderAt("/home");
  await act(() => Promise.resolve());
  expect(screen.getByRole("link", { name: "Brain Landscape" })).toBeTruthy();
  landscapeStatus.mockResolvedValue({
    epoch: null,
    built_at: null,
    pending: false,
  });
});

test("neurofeedback sits under Protocols in the personal rail, only when it is on", () => {
  const keys = (
    on: boolean,
    e: Parameters<typeof sectionsFor>[0] = "personal"
  ) => sectionsFor(e, { neurofeedback: on }).map((s) => s.key);
  expect(keys(false)).not.toContain("neurofeedback");
  expect(keys(true).slice(0, 3)).toEqual([
    "home",
    "protocols",
    "neurofeedback",
  ]);
  // a person's own map: never in an organisation's rail
  expect(keys(true, "therapy")).not.toContain("neurofeedback");
});

test("an organisation's rail has its people and no personal map", () => {
  const keys = (e: Parameters<typeof sectionsFor>[0]) =>
    sectionsFor(e).map((s) => s.key);
  expect(keys("personal")).toContain("landscape");
  expect(keys("personal")).not.toContain("people");
  expect(keys("therapy")).toEqual([
    "home",
    "patients",
    "protocols",
    "recordings",
    "media",
    "people",
  ]);
  // one page, the laboratory's word for the people it records
  expect(keys("research")).toEqual(
    keys("therapy").map((k) => (k === "patients" ? "participants" : k))
  );
});

test("with organisations on, the switcher shows the chosen clinic", async () => {
  features.mockResolvedValue({ features: { workspaces_multi: true } });
  workspaces.mockResolvedValue([
    {
      id: "p",
      kind: "personal",
      name: "Personal",
      status: "active",
      relations: ["owner"],
    },
    {
      id: "c",
      kind: "practice",
      name: "Studio Uno",
      status: "active",
      relations: ["member"],
    },
  ]);
  window.localStorage.setItem(SELECTED_WORKSPACE_KEY, "c");
  renderAt("/home");
  expect(await screen.findByRole("link", { name: "People" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Patients" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Brain Landscape" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Change workspace/ }));
  expect(
    screen.getByRole("menuitemradio", { name: /Clinic · Member/ })
  ).toBeTruthy();
  features.mockResolvedValue({ features: {} });
  workspaces.mockResolvedValue([
    {
      id: "p",
      kind: "personal",
      name: "Personal",
      status: "active",
      relations: ["owner"],
    },
  ]);
});

test("someone's patient with no seat is sent to Today and sees no rail", async () => {
  me.mockResolvedValueOnce({
    email: "pat@example.com",
    role: "user",
    shell: "client",
    is_client: true,
  });
  renderAt("/protocols");
  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/today"));
  expect(screen.queryByText("page")).toBeNull();
});

const CLINIC = {
  id: "c",
  kind: "practice",
  name: "Studio Uno",
  status: "active",
  relations: ["member"],
};
const OWN = {
  id: "p",
  kind: "personal",
  name: "Personal",
  status: "active",
  relations: ["owner"],
};

test("a carer who is also a patient goes from the clinic to their own training and back", async () => {
  features.mockResolvedValue({ features: { workspaces_multi: true } });
  workspaces.mockResolvedValue([OWN, CLINIC]);
  me.mockResolvedValue({
    email: "ada@lab.org",
    role: "user",
    shell: "app",
    is_client: true,
  });
  window.localStorage.setItem(SELECTED_WORKSPACE_KEY, "c");
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  const view = renderAt("/home");
  fireEvent.click(await screen.findByRole("button", { name: "My training" }));
  expect(assign).toHaveBeenCalledWith("/today");
  expect(window.localStorage.getItem(SELECTED_WORKSPACE_KEY)).toBe("p");
  view.unmount();

  resetPinnedWorkspace();
  function Page() {
    return <AppScreen>page</AppScreen>;
  }
  renderAt("/today", <Page />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Work at Studio Uno" })
  );
  expect(assign).toHaveBeenLastCalledWith("/home");
  expect(window.localStorage.getItem(SELECTED_WORKSPACE_KEY)).toBe("c");
  vi.unstubAllGlobals();
  features.mockResolvedValue({ features: {} });
  workspaces.mockResolvedValue([OWN]);
  me.mockResolvedValue({ email: "ada@lab.org", role: "user" });
});

test("a clinic's rail says nothing of a training that is not there", async () => {
  features.mockResolvedValue({ features: { workspaces_multi: true } });
  workspaces.mockResolvedValue([OWN, CLINIC]);
  window.localStorage.setItem(SELECTED_WORKSPACE_KEY, "c");
  renderAt("/home");
  await screen.findByRole("link", { name: "Patients" });
  expect(screen.queryByRole("button", { name: "My training" })).toBeNull();
  features.mockResolvedValue({ features: {} });
  workspaces.mockResolvedValue([OWN]);
});

test("the personal rail follows the tier: the headband's sections are Premium's", () => {
  const keys = (
    tier: "free" | "pro" | "premium" | null,
    e: Parameters<typeof sectionsFor>[0] = "personal",
    exercises = true
  ) =>
    sectionsFor(e, { tier, exercises, neurofeedback: true }).map((s) => s.key);
  // Free: home and Exercises; Pro the same (its program and history are on home)
  expect(keys("free")).toEqual(["home", "exercises"]);
  expect(keys("pro")).toEqual(["home", "exercises"]);
  // Premium: everything, the headband's sections included
  expect(keys("premium")).toEqual([
    "home",
    "exercises",
    "protocols",
    "neurofeedback",
    "media",
    "recordings",
    "landscape",
  ]);
  // the Free and Pro screens off: no Exercises entry, the tier still gates
  expect(keys("free", "personal", false)).toEqual(["home"]);
  expect(keys("premium", "personal", false)).not.toContain("exercises");
  // tier unknown (still asked): the rail as it was
  expect(keys(null)).toEqual(keys("premium"));
});

test("an organisation's rail keeps what the role allows, whatever the tier", () => {
  for (const edition of ["therapy", "research"] as const) {
    const org = (tier: "free" | "pro" | "premium" | null) =>
      sectionsFor(edition, { tier, exercises: true }).map((s) => s.key);
    expect(org("free")).toEqual(org("premium"));
    expect(org("pro")).toEqual(org(null));
    expect(org("free")).toContain("protocols");
    expect(org("free")).toContain("recordings");
  }
});

/** The rail's link names, in order. */
const rail = () =>
  screen
    .getAllByRole("link")
    .map((a) => a.textContent)
    .filter((n) => n !== null);

const V5 = { exercises: true, entitlements: true, programs: true };

const places = () =>
  screen
    .getAllByRole("link")
    .map((a) => a.textContent)
    .filter((name) => name !== "");

test("whoever trains has the bar with their places, and the front door leads to Today", async () => {
  features.mockResolvedValue({ features: V5 });
  entitlements.mockResolvedValue({
    enabled: true,
    tier: "free",
    grants: [],
    trial_available: true,
  });
  replace.mockClear();
  const view = renderAt("/home");
  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/today"));
  expect(screen.queryByText("page")).toBeNull();
  view.unmount();

  renderAt("/today", <AppScreen>page</AppScreen>);
  expect(await screen.findByRole("link", { name: "Today" })).toBeTruthy();
  // Free: what does not exist is absent, and nothing of the headband is there
  expect(places()).toEqual(["Today", "Games", "Me"]);
  expect(screen.queryByRole("complementary", { name: "Sections" })).toBeNull();
  features.mockResolvedValue({ features: {} });
  entitlements.mockResolvedValue({
    enabled: true,
    tier: "premium",
    grants: [],
    trial_available: false,
  });
});

test("a Free carer's clinic rail keeps what the seat allows", async () => {
  features.mockResolvedValue({ features: { ...V5, workspaces_multi: true } });
  entitlements.mockResolvedValue({
    enabled: true,
    tier: "free",
    grants: [],
    trial_available: true,
  });
  workspaces.mockResolvedValue([
    {
      id: "p",
      kind: "personal",
      name: "Personal",
      status: "active",
      relations: ["owner"],
    },
    {
      id: "c",
      kind: "practice",
      name: "Studio Uno",
      status: "active",
      relations: ["member"],
    },
  ]);
  window.localStorage.setItem(SELECTED_WORKSPACE_KEY, "c");
  renderAt("/home");
  expect(await screen.findByRole("link", { name: "Patients" })).toBeTruthy();
  await act(() => new Promise((r) => setTimeout(r, 0)));
  for (const name of ["Protocols", "My media", "Recordings"])
    expect(screen.getByRole("link", { name })).toBeTruthy();
  expect(rail()).not.toContain("Exercises");
  features.mockResolvedValue({ features: {} });
  entitlements.mockResolvedValue({
    enabled: true,
    tier: "premium",
    grants: [],
    trial_available: false,
  });
  workspaces.mockResolvedValue([
    {
      id: "p",
      kind: "personal",
      name: "Personal",
      status: "active",
      relations: ["owner"],
    },
  ]);
});

test("with the entitlements flag off everyone's rail is Premium's, no tier asked", async () => {
  features.mockResolvedValue({ features: { exercises: true, programs: true } });
  entitlements.mockClear();
  renderAt("/home");
  expect(
    await screen.findByRole("link", { name: "Brain Landscape" })
  ).toBeTruthy();
  for (const name of ["Protocols", "My media", "Recordings"])
    expect(screen.getByRole("link", { name })).toBeTruthy();
  expect(entitlements).not.toHaveBeenCalled();
  features.mockResolvedValue({ features: {} });
});

test("in focus mode the chrome is out of reach of the keyboard and of a reader, and comes back after", async () => {
  function Playing({ on }: { on: boolean }) {
    useFocusMode(on);
    return <p>a session, full screen</p>;
  }
  const shell = (on: boolean) => (
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <AppShell>
          <Playing on={on} />
        </AppShell>
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
  pathname.mockReturnValue("/home");
  const view = render(shell(false));
  const rail = screen.getByRole("complementary", { name: "Sections" });
  const bar = screen
    .getByRole("button", { name: "Open navigation" })
    .closest("header")!;
  expect(rail.hasAttribute("inert")).toBe(false);
  expect(bar.hasAttribute("inert")).toBe(false);

  view.rerender(shell(true));
  await act(() => Promise.resolve());
  expect(rail.hasAttribute("inert")).toBe(true);
  expect(bar.hasAttribute("inert")).toBe(true);

  view.rerender(shell(false));
  await act(() => Promise.resolve());
  expect(rail.hasAttribute("inert")).toBe(false);
  expect(bar.hasAttribute("inert")).toBe(false);
});
