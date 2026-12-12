import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { IntlEn } from "@/i18n/testing";
import AdminExercisesPage, { tokenState } from "./page";

const get = vi.fn();
const post = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (path: string) => get(path),
    post: (path: string, body: unknown) => post(path, body),
  },
}));
let exercisesOn = true;
vi.mock("@/lib/features", async (orig) => ({
  ...(await orig<typeof import("@/lib/features")>()),
  useFeature: (name: string) => name === "exercises" && exercisesOn,
}));

const VERSIONS = [
  {
    slug: "garden-gate",
    version: "0.2.0",
    state: "published",
    checksum: "4f7206d5d1e9",
    commit: "811613b0c0ffee",
    paradigm: "go_nogo",
    published_at: "2026-12-10T17:00:00Z",
    withdrawn_at: null,
    created_at: "2026-12-10T16:59:00Z",
  },
  {
    slug: "garden-gate",
    version: "0.1.0",
    state: "withdrawn",
    checksum: "aaaa",
    commit: "1234567890",
    paradigm: "go_nogo",
    published_at: "2026-12-08T10:00:00Z",
    withdrawn_at: "2026-12-10T17:01:00Z",
    created_at: "2026-12-08T09:59:00Z",
  },
];
const TOKEN = {
  id: "t1",
  name: "exercises CI, dev",
  scope: "exercises:publish",
  expires_at: "2099-01-01T00:00:00Z",
  revoked_at: null,
  last_used_at: null,
  created_at: "2026-12-10T17:00:00Z",
};

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <IntlEn>
      <QueryClientProvider client={client}>
        <AdminExercisesPage />
      </QueryClientProvider>
    </IntlEn>
  );
}

beforeEach(() => {
  exercisesOn = true;
  get.mockImplementation((path: string) =>
    Promise.resolve(path === "admin/exercises" ? VERSIONS : [TOKEN])
  );
  post.mockResolvedValue({});
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  get.mockReset();
  post.mockReset();
  vi.restoreAllMocks();
});

test("lists every version, and only a published one can be withdrawn", async () => {
  renderPage();
  expect(await screen.findByText("0.2.0")).toBeTruthy();
  expect(screen.getByText("Published")).toBeTruthy();
  expect(screen.getByText("Withdrawn")).toBeTruthy();
  // the commit is shortened, as on GitHub
  expect(screen.getAllByText(/commit 811613b ·/)).toHaveLength(1);

  const withdraw = screen.getAllByRole("button", { name: "Withdraw" });
  expect(withdraw).toHaveLength(1);
  fireEvent.click(withdraw[0]);
  expect(window.confirm).toHaveBeenCalled();
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith(
      "admin/exercises/garden-gate/0.2.0/withdraw",
      {}
    )
  );
});

test("a refused confirmation withdraws nothing", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(false);
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Withdraw" }));
  expect(post).not.toHaveBeenCalled();
});

test("a new token's secret is shown once, until the admin has saved it", async () => {
  post.mockResolvedValue({
    ...TOKEN,
    id: "t2",
    token: "btx_secret-shown-once",
  });
  renderPage();
  await screen.findByText("exercises CI, dev");
  const make = screen.getByRole("button", { name: "Make a token" });
  // a token needs to say what it is for
  expect((make as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("What the token is for"), {
    target: { value: "  exercises CI, dev  " },
  });
  fireEvent.click(make);
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith("admin/exercises/tokens", {
      name: "exercises CI, dev",
      days: 90,
    })
  );
  expect((await screen.findByTestId("token-secret")).textContent).toBe(
    "btx_secret-shown-once"
  );
  fireEvent.click(screen.getByRole("button", { name: "I have saved it" }));
  expect(screen.queryByTestId("token-secret")).toBeNull();
  expect(screen.queryByText("btx_secret-shown-once")).toBeNull();
});

test("an active token can be revoked; a revoked or expired one cannot", async () => {
  get.mockImplementation((path: string) =>
    Promise.resolve(
      path === "admin/exercises"
        ? []
        : [
            TOKEN,
            {
              ...TOKEN,
              id: "t3",
              name: "old",
              revoked_at: "2026-12-01T00:00:00Z",
            },
            {
              ...TOKEN,
              id: "t4",
              name: "stale",
              expires_at: "2020-01-01T00:00:00Z",
            },
          ]
    )
  );
  renderPage();
  expect(await screen.findByText("Nothing published here yet.")).toBeTruthy();
  await screen.findByText("old");
  expect(screen.getByText("Revoked")).toBeTruthy();
  expect(screen.getByText("Expired")).toBeTruthy();
  const revoke = screen.getAllByRole("button", { name: "Revoke" });
  expect(revoke).toHaveLength(1);
  fireEvent.click(revoke[0]);
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith("admin/exercises/tokens/t1/revoke", {})
  );
});

test("each section shows its own failure, and a later success clears it", async () => {
  const { ApiRequestError } = await import("@/lib/api");
  const refuse = (code: string) =>
    Promise.reject(
      new ApiRequestError(409, { code, message: `refused: ${code}` })
    );
  post.mockImplementation((path: string) =>
    path.endsWith("/withdraw")
      ? refuse("version_pinned")
      : path.endsWith("/revoke")
        ? refuse("token_gone")
        : Promise.resolve({ ...TOKEN, id: "t9", token: "btx_new" })
  );
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Withdraw" }));
  const versions = screen.getByRole("region", { name: "Published versions" });
  const tokens = screen.getByRole("region", { name: "Publish tokens" });
  await waitFor(() =>
    expect(versions.querySelector("[role=alert]")).toBeTruthy()
  );
  // the failed withdrawal does not hide a failed revocation
  fireEvent.click(await screen.findByRole("button", { name: "Revoke" }));
  await waitFor(() =>
    expect(tokens.querySelector("[role=alert]")).toBeTruthy()
  );
  // making a token then succeeds: the tokens' failure goes, the versions' stays
  fireEvent.change(screen.getByLabelText("What the token is for"), {
    target: { value: "second" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Make a token" }));
  await screen.findByTestId("token-secret");
  expect(tokens.querySelector("[role=alert]")).toBeNull();
  expect(versions.querySelector("[role=alert]")).toBeTruthy();
  // one secret at a time: no second token while this one is on screen
  fireEvent.change(screen.getByLabelText("What the token is for"), {
    target: { value: "third" },
  });
  expect(
    (screen.getByRole("button", { name: "Make a token" }) as HTMLButtonElement)
      .disabled
  ).toBe(true);
});

test("with the flag off the page says so and asks the API nothing", () => {
  exercisesOn = false;
  renderPage();
  expect(
    screen.getByText("Exercises are off in this environment.")
  ).toBeTruthy();
  expect(get).not.toHaveBeenCalled();
});

test("a token's state: revoked wins over expired", () => {
  const now = new Date("2026-12-10T00:00:00Z");
  expect(
    tokenState({ revoked_at: null, expires_at: "2027-01-01T00:00:00Z" }, now)
  ).toBe("active");
  expect(
    tokenState({ revoked_at: null, expires_at: "2026-12-10T00:00:00Z" }, now)
  ).toBe("expired");
  expect(
    tokenState(
      {
        revoked_at: "2026-12-01T00:00:00Z",
        expires_at: "2020-01-01T00:00:00Z",
      },
      now
    )
  ).toBe("revoked");
});
