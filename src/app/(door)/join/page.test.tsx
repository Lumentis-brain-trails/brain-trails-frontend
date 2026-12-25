import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../../messages/en.json";
import { refusal, renderApp } from "@/test/person";
import JoinPage from "./page";

const post = vi.fn();
const login = vi.fn(async () => ({}));
const logout = vi.fn(async () => ({}));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: async () => ({ features: {} }),
    post: (p: string, b?: unknown) => post(p, b),
    logout: () => logout(),
    login: (...a: unknown[]) => login(...(a as [])),
  },
}));
const TOKEN = "a-token-long-enough-to-look-up";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams({ token: TOKEN }),
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/join",
}));

const OFFER = {
  email: "ada@example.com",
  expires_at: "2027-01-10T10:00:00Z",
  has_account: false,
  relation: "client",
  sees: ["games", "eeg", "context", "progress", "messages"],
  sees_version: "v2",
  state: "open",
  workspace_kind: "practice",
  workspace_name: "Studio Uno",
};
let offer: Record<string, unknown>;
let signedIn: string | null;
let answers: Record<string, unknown>;
const assign = vi.fn();
const reload = vi.fn();

beforeEach(() => {
  offer = OFFER;
  signedIn = null;
  answers = {};
  window.sessionStorage.clear();
  assign.mockClear();
  reload.mockClear();
  login.mockClear();
  post.mockReset().mockImplementation(async (path: string) => {
    if (path === "invitations/lookup") return offer;
    if (answers[path] instanceof Error) throw answers[path];
    return answers[path] ?? { id: "w" };
  });
  vi.stubGlobal("fetch", async () =>
    signedIn
      ? Response.json({ email: signedIn })
      : new Response(null, { status: 401 })
  );
  vi.stubGlobal("location", { ...window.location, assign, reload });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const j = en.join.client;
const sent = (path: string) =>
  post.mock.calls.filter(([p]) => p === path).map(([, body]) => body);

test("a clinic's invitation says what it will see before there is an account, and carries the list's version", async () => {
  renderApp(<JoinPage />);
  expect(await screen.findByText("What Studio Uno will see")).toBeTruthy();
  for (const line of Object.values(en.app.sees))
    expect(screen.getByText(line)).toBeTruthy();
  const create = screen.getByRole("button", { name: j.agreeCreate });
  expect((create as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText(new RegExp(j.password)), {
    target: { value: "long enough" },
  });
  for (const tick of screen.getAllByRole("switch")) fireEvent.click(tick);
  expect((create as HTMLButtonElement).disabled).toBe(false);
  fireEvent.click(create);
  await waitFor(() => expect(assign).toHaveBeenCalledWith("/today"));
  expect(sent("invitations/register")).toEqual([
    {
      token: TOKEN,
      password: "long enough",
      adult: true,
      consent: true,
      locale: "en",
      accepted_version: "v2",
    },
  ]);
});

test("someone with an account agrees with it, and is told their levels come along", async () => {
  signedIn = "Ada@example.com";
  offer = { ...OFFER, has_account: true };
  renderApp(<JoinPage />);
  expect(await screen.findByText(j.levels)).toBeTruthy();
  fireEvent.click(await screen.findByRole("button", { name: j.agree }));
  await waitFor(() => expect(assign).toHaveBeenCalledWith("/today"));
  expect(sent("invitations/accept")).toEqual([
    { token: TOKEN, accepted_version: "v2" },
  ]);
});

test("a list that changed meanwhile is read again, never agreed to unseen", async () => {
  signedIn = "ada@example.com";
  answers["invitations/accept"] = refusal(422, "acceptance_required");
  renderApp(<JoinPage />);
  fireEvent.click(await screen.findByRole("button", { name: j.agree }));
  expect(await screen.findByText(j.moved)).toBeTruthy();
  offer = { ...OFFER, sees_version: "v3" };
  delete answers["invitations/accept"];
  fireEvent.click(screen.getByRole("button", { name: j.again }));
  await waitFor(() => expect(screen.queryByText(j.moved)).toBeNull());
  await waitFor(() => expect(sent("invitations/lookup")).toHaveLength(2));
  fireEvent.click(screen.getByRole("button", { name: j.agree }));
  await waitFor(() =>
    expect(sent("invitations/accept").at(-1)).toMatchObject({
      accepted_version: "v3",
    })
  );
});

test("a list with something the page cannot say opens no account", async () => {
  offer = { ...OFFER, sees: ["games", "something_new"] };
  renderApp(<JoinPage />);
  expect(await screen.findByText(en.app.accept.oldTitle)).toBeTruthy();
  expect(screen.queryByRole("button", { name: j.agreeCreate })).toBeNull();
});

test("a laboratory has no such list, and its words are its own", async () => {
  offer = { ...OFFER, workspace_kind: "lab", sees: [], sees_version: null };
  renderApp(<JoinPage />);
  expect(await screen.findByRole("button", { name: j.create })).toBeTruthy();
  expect(screen.queryByText("What Studio Uno will see")).toBeNull();
  expect(screen.getByText(/do your sessions/)).toBeTruthy();
});

test("a seat's invitation opens the clinic, not Today", async () => {
  signedIn = "ada@example.com";
  offer = { ...OFFER, relation: "member", sees: [], sees_version: null };
  renderApp(<JoinPage />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Join Studio Uno" })
  );
  await waitFor(() => expect(assign).toHaveBeenCalledWith("/clinic"));
});

test("an invitation that is over, or somebody else's, cannot be taken", async () => {
  offer = { ...OFFER, state: "expired" };
  const view = renderApp(<JoinPage />);
  expect(await screen.findByText(en.join.closed.expired)).toBeTruthy();
  expect(screen.queryByRole("button", { name: j.agreeCreate })).toBeNull();
  view.unmount();
  offer = OFFER;
  signedIn = "bob@example.com";
  renderApp(<JoinPage />);
  expect(await screen.findByText(/You are signed in as bob/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: j.agree })).toBeNull();
});

test("signed in as somebody else: what the clinic sees is there to read, and one button signs out", async () => {
  signedIn = "bob@example.com";
  offer = { ...OFFER, has_account: true };
  renderApp(<JoinPage />);
  expect(await screen.findByText("What Studio Uno will see")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: en.join.signOut }));
  await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
  // the invitation is still in hand for the sign-in that follows
  await waitFor(() =>
    expect(window.sessionStorage.getItem("bt-join-token")).toBe(TOKEN)
  );
  await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
});
