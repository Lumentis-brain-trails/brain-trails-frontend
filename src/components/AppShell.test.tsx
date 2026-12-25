import { readdirSync } from "node:fs";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import messages from "../../messages/en.json";
import { AppScreen } from "@/components/shell/GlassShell";
import { AppShell } from "./AppShell";
import {
  ADMIN_SECTIONS,
  CLINIC_SECTIONS,
  isCurrentSection,
} from "@/components/shell/sections";
import { SELECTED_WORKSPACE_KEY, resetPinnedWorkspace } from "@/lib/workspace";
import { isRetired } from "@/lib/retired";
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

const places = () =>
  within(screen.getByRole("navigation", { name: "Sections" }))
    .getAllByRole("link")
    .map((a) => a.textContent);

const OWN = {
  id: "p",
  kind: "personal",
  name: "Personal",
  status: "active",
  relations: ["owner"],
};
const CLINIC = {
  id: "c",
  kind: "practice",
  name: "Studio Uno",
  status: "active",
  relations: ["member"],
};
const V5 = { exercises: true, entitlements: true, programs: true };

/** A carer at work in Studio Uno. */
function inClinic() {
  features.mockResolvedValue({ features: { workspaces_multi: true } });
  workspaces.mockResolvedValue([OWN, CLINIC]);
  window.localStorage.setItem(SELECTED_WORKSPACE_KEY, "c");
}

afterEach(() => {
  features.mockResolvedValue({ features: {} });
  workspaces.mockResolvedValue([OWN]);
  me.mockResolvedValue({ email: "ada@lab.org", role: "user" });
  entitlements.mockResolvedValue({
    enabled: true,
    tier: "premium",
    grants: [],
    trial_available: false,
  });
  replace.mockClear();
});

test("a section owns its subpaths, not every href it starts with", () => {
  expect(isCurrentSection("/patientsx", "/patients")).toBe(false);
  expect(isCurrentSection("/patients", "/patients")).toBe(true);
  expect(isCurrentSection("/patients/abc", "/patients")).toBe(true);
  // a section that starts lower down takes its own pages
  expect(isCurrentSection("/admin/exercises", "/admin", ADMIN_SECTIONS)).toBe(
    false
  );
  expect(isCurrentSection("/admin/gallery", "/admin", ADMIN_SECTIONS)).toBe(
    true
  );
});

test("no section of the desk is a retired page", () => {
  for (const s of [...CLINIC_SECTIONS, ...ADMIN_SECTIONS])
    expect(isRetired(s.href), s.href).toBe(false);
});

test("whoever trains has the bar with their places and no column, whatever the tier", async () => {
  features.mockResolvedValue({ features: V5 });
  for (const tier of ["free", "premium"] as const) {
    entitlements.mockResolvedValue({
      enabled: true,
      tier,
      grants: [],
      trial_available: tier === "free",
    });
    const view = renderAt("/today", <AppScreen>page</AppScreen>);
    expect(await screen.findByRole("link", { name: "Today" })).toBeTruthy();
    // what does not exist for an account is absent; the headband adds no place
    expect(places()).toEqual(
      tier === "free"
        ? ["Today", "Games", "Me"]
        : ["Today", "Path", "Games", "Progress", "Me"]
    );
    expect(
      screen.queryByRole("complementary", { name: "Sections" })
    ).toBeNull();
    for (const a of screen.getAllByRole("link"))
      expect(isRetired(a.getAttribute("href")!)).toBe(false);
    view.unmount();
  }
});

test("with the training flags off a person still has the glass, with the places left", async () => {
  renderAt("/today", <AppScreen>page</AppScreen>);
  expect(await screen.findByRole("link", { name: "Today" })).toBeTruthy();
  expect(places()).toEqual(["Today", "Me"]);
});

test("a person has no clinic page: it leads to Today", async () => {
  for (const path of ["/patients", "/clinic", "/people"]) {
    replace.mockClear();
    const view = renderAt(path);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/today"));
    expect(screen.queryByText("page")).toBeNull();
    view.unmount();
  }
});

test("a carer's first sign-in reaches the desk: the person's Today, and its welcome, are not on the way", async () => {
  // a seat in Studio Uno, and nothing ever chosen in this browser
  features.mockResolvedValue({ features: { workspaces_multi: true } });
  workspaces.mockResolvedValue([OWN, CLINIC]);
  // sign-in leads to /today: the page that would send a first visit to /welcome is
  // never mounted, and the clinic's day is where it goes
  const door = renderAt("/today", <p>own Today</p>);
  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/clinic"));
  expect(screen.queryByText("own Today")).toBeNull();
  expect(replace).not.toHaveBeenCalledWith("/welcome");
  door.unmount();

  // and the desk's own pages open, in the clinic's column
  for (const path of ["/clinic", "/patients", "/people"]) {
    replace.mockClear();
    const view = renderAt(path);
    expect(await screen.findByText("page")).toBeTruthy();
    expect(
      screen.getByRole("complementary", { name: "Sections" })
    ).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    view.unmount();
  }
  // nothing was chosen for them: their own training is still one press away
  expect(window.localStorage.getItem(SELECTED_WORKSPACE_KEY)).toBeNull();
});

test("a carer in their own room who opens a page of the desk is taken to work, not to Today", async () => {
  features.mockResolvedValue({ features: { workspaces_multi: true } });
  workspaces.mockResolvedValue([OWN, CLINIC]);
  // they chose their own training here, some day
  window.localStorage.setItem(SELECTED_WORKSPACE_KEY, "p");
  const reload = vi.fn();
  vi.stubGlobal("location", { ...window.location, reload });
  renderAt("/patients/abc-123");
  await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  expect(window.localStorage.getItem(SELECTED_WORKSPACE_KEY)).toBe("c");
  // never by way of Today, where a first visit meets the welcome
  expect(replace).not.toHaveBeenCalled();
  expect(screen.queryByText("page")).toBeNull();
  vi.unstubAllGlobals();
});

test("a carer who chose their own training keeps it: Today is theirs, with the way to work", async () => {
  features.mockResolvedValue({ features: { workspaces_multi: true } });
  workspaces.mockResolvedValue([OWN, CLINIC]);
  window.localStorage.setItem(SELECTED_WORKSPACE_KEY, "p");
  renderAt("/today", <AppScreen>own Today</AppScreen>);
  expect(await screen.findByText("own Today")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Work at Studio Uno" })
  ).toBeTruthy();
  expect(replace).not.toHaveBeenCalled();
});

test("someone's patient with no seat has the training pages only", async () => {
  me.mockResolvedValue({
    email: "pat@example.com",
    role: "user",
    shell: "client",
    is_client: true,
  });
  renderAt("/admin");
  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/today"));
  expect(screen.queryByText("page")).toBeNull();
});

test("a clinic has its column: its day, its patients, its people, and nothing retired", async () => {
  inClinic();
  renderAt("/patients/abc-123");
  expect(await screen.findByRole("link", { name: "Patients" })).toBeTruthy();
  const column = screen.getByRole("complementary", { name: "Sections" });
  expect(
    within(column)
      .getAllByRole("link")
      .map((a) => a.textContent)
      .filter(Boolean)
  ).toEqual(["Today", "Patients", "People", "Account"]);
  expect(current()).toEqual(["Patients"]);
  for (const a of within(column).getAllByRole("link"))
    expect(isRetired(a.getAttribute("href")!)).toBe(false);
  expect(screen.getByText("page")).toBeTruthy();
});

test("a carer of two clinics goes from one to the other in the column", async () => {
  inClinic();
  workspaces.mockResolvedValue([
    OWN,
    CLINIC,
    { ...CLINIC, id: "d", name: "Studio Due" },
  ]);
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  renderAt("/clinic");
  const other = await screen.findByRole("button", {
    name: "Work at Studio Due",
  });
  // the clinic one is in is not offered as somewhere to go
  expect(
    screen.queryByRole("button", { name: "Work at Studio Uno" })
  ).toBeNull();
  fireEvent.click(other);
  expect(assign).toHaveBeenCalledWith("/clinic");
  expect(window.localStorage.getItem(SELECTED_WORKSPACE_KEY)).toBe("d");
  vi.unstubAllGlobals();
});

test("a carer has no Today of the person's in the clinic: it leads to the clinic's day", async () => {
  inClinic();
  renderAt("/today");
  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/clinic"));
  expect(screen.queryByText("page")).toBeNull();
});

test("a carer goes from the clinic to their own training and back", async () => {
  inClinic();
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  const view = renderAt("/clinic");
  fireEvent.click(await screen.findByRole("button", { name: "My training" }));
  expect(assign).toHaveBeenCalledWith("/today");
  expect(window.localStorage.getItem(SELECTED_WORKSPACE_KEY)).toBe("p");
  view.unmount();

  resetPinnedWorkspace();
  renderAt("/today", <AppScreen>page</AppScreen>);
  fireEvent.click(
    await screen.findByRole("button", { name: "Work at Studio Uno" })
  );
  expect(assign).toHaveBeenLastCalledWith("/clinic");
  expect(window.localStorage.getItem(SELECTED_WORKSPACE_KEY)).toBe("c");
  vi.unstubAllGlobals();
});

test("a laboratory and a school are not rooms of the app", async () => {
  features.mockResolvedValue({ features: { workspaces_multi: true } });
  workspaces.mockResolvedValue([
    OWN,
    { ...CLINIC, id: "l", kind: "lab", name: "Lab Due" },
    { ...CLINIC, id: "s", kind: "school", name: "Scuola Tre" },
  ]);
  window.localStorage.setItem(SELECTED_WORKSPACE_KEY, "l");
  renderAt("/today", <AppScreen>page</AppScreen>);
  expect(await screen.findByRole("link", { name: "Today" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Lab Due/ })).toBeNull();
  expect(screen.queryByRole("button", { name: /Scuola Tre/ })).toBeNull();
});

test("an admin's pages stand on the desk, with the admin's sections", async () => {
  me.mockResolvedValue({ email: "root@lab.org", role: "admin" });
  renderAt("/admin/exercises");
  expect(await screen.findByRole("link", { name: "Games" })).toBeTruthy();
  expect(current()).toEqual(["Games"]);
  expect(screen.getByRole("link", { name: "My training" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Patients" })).toBeNull();
});

test("the list of who signed up is in the column only where the backend has it", async () => {
  me.mockResolvedValue({ email: "root@lab.org", role: "admin" });
  renderAt("/admin");
  expect(await screen.findByRole("link", { name: "Games" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Signed up" })).toBeNull();
  cleanup();
  features.mockResolvedValue({ features: { people_overview: true } });
  renderAt("/admin/people/u1");
  expect(await screen.findByRole("link", { name: "Signed up" })).toBeTruthy();
  expect(current()).toEqual(["Signed up"]);
});

/** Every address under `/admin`, read from the pages themselves: a new one is covered. */
const ADMIN_PAGES = readdirSync("src/app/(admin)", { recursive: true })
  .map(String)
  .filter((file) => file.endsWith("page.tsx"))
  .map((file) =>
    `/${file.replace(/\/page\.tsx$/, "")}`.replace(/\[\w+\]/, "x")
  );

test("whoever is not an admin is taken home from every admin page, and sees none", async () => {
  expect(ADMIN_PAGES).toContain("/admin");
  expect(ADMIN_PAGES).toContain("/admin/people/x");
  for (const path of ADMIN_PAGES) {
    renderAt(path);
    await vi.waitFor(() =>
      expect(replace, path).toHaveBeenCalledWith("/today")
    );
    expect(screen.queryByText("page"), path).toBeNull();
    expect(screen.queryByRole("complementary"), path).toBeNull();
    cleanup();
    replace.mockClear();
  }
  // a carer at work: their clinic
  inClinic();
  renderAt("/admin");
  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/clinic"));
  expect(screen.queryByText("page")).toBeNull();
});

test("the column's drawer opens from the top bar and closes on Escape", async () => {
  inClinic();
  renderAt("/clinic");
  const open = await screen.findByRole("button", { name: "Open navigation" });
  expect(open.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(open);
  expect(open.getAttribute("aria-expanded")).toBe("true");
  fireEvent.keyDown(window, { key: "Escape" });
  expect(open.getAttribute("aria-expanded")).toBe("false");
});

test("in focus mode the column is out of reach of the keyboard and of a reader, and comes back after", async () => {
  inClinic();
  function Playing({ on }: { on: boolean }) {
    useFocusMode(on);
    return <p>a session, full screen</p>;
  }
  const client = new QueryClient();
  const shell = (on: boolean) => (
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={client}>
        <AppShell>
          <Playing on={on} />
        </AppShell>
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
  pathname.mockReturnValue("/clinic");
  const view = render(shell(false));
  const column = await screen.findByRole("complementary", { name: "Sections" });
  const bar = screen
    .getByRole("button", { name: "Open navigation" })
    .closest("header")!;
  expect(column.hasAttribute("inert")).toBe(false);
  expect(bar.hasAttribute("inert")).toBe(false);

  view.rerender(shell(true));
  await act(() => Promise.resolve());
  expect(column.hasAttribute("inert")).toBe(true);
  expect(bar.hasAttribute("inert")).toBe(true);

  view.rerender(shell(false));
  await act(() => Promise.resolve());
  expect(column.hasAttribute("inert")).toBe(false);
  expect(bar.hasAttribute("inert")).toBe(false);
});
