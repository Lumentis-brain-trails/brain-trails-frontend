/** Who asks for Pro or Premium, and what the admin's answer sends. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { IntlEn } from "@/i18n/testing";
import AdminPlansPage from "./page";

const get = vi.fn();
const post = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (path: string) => get(path),
    post: (path: string, body: unknown) => post(path, body),
  },
}));
let on = true;
vi.mock("@/lib/features", async (orig) => ({
  ...(await orig<typeof import("@/lib/features")>()),
  useFeature: (name: string) => name === "tier_requests" && on,
}));

const ROW = {
  id: "r1",
  user_id: "u1",
  email: "anna@example.com",
  tier: "premium",
  status: "pending",
  current_tier: "free",
  created_at: "2026-12-25T12:00:00Z",
  decided_at: null,
};
let waiting: unknown[];

beforeEach(() => {
  on = true;
  waiting = [ROW];
  get.mockReset();
  post.mockReset();
  get.mockImplementation(async (path: string) =>
    path === "admin/users"
      ? [{ id: "u9", email: "Trial@example.com" }]
      : path.includes("status=pending")
        ? waiting
        : []
  );
});
afterEach(cleanup);

const open = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <IntlEn>
        <AdminPlansPage />
      </IntlEn>
    </QueryClientProvider>
  );

test.each([
  ["Accept", "approve"],
  ["Decline", "reject"],
])(
  "%s answers the request, and the queue is read again",
  async (name, decision) => {
    post.mockImplementation(async () => {
      waiting = [];
      return ROW;
    });
    open();
    expect(await screen.findByText("anna@example.com")).toBeInTheDocument();
    expect(screen.getByText(/Asks for Premium, has Free/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name }));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith("admin/tier-requests/r1/decide", {
        decision,
      })
    );
    expect(await screen.findByText("No requests waiting.")).toBeInTheDocument();
  }
);

test("a plan is given by email, without a request, and can be taken back", async () => {
  post.mockResolvedValue({ id: "g1" });
  open();
  const give = await screen.findByRole("button", { name: "Give Pro" });
  const email = screen.getByLabelText("Email");
  fireEvent.change(email, { target: { value: "nobody@example.com" } });
  expect(
    await screen.findByText("No account has this email.")
  ).toBeInTheDocument();
  expect(give).toBeDisabled();
  fireEvent.change(email, { target: { value: " trial@example.com" } });
  await waitFor(() => expect(give).toBeEnabled());
  fireEvent.click(give);
  expect(
    await screen.findByText(/Trial@example.com has Pro from now on/)
  ).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith("admin/users/u9/entitlements", {
    tier: "pro",
  });
  fireEvent.click(screen.getByRole("button", { name: "Take it back" }));
  expect(
    await screen.findByText("Taken back from Trial@example.com.")
  ).toBeInTheDocument();
  expect(post).toHaveBeenLastCalledWith(
    "admin/entitlements/g1/revoke",
    undefined
  );
});

test("what was answered is listed, with nothing left to press", async () => {
  get.mockImplementation(async (path: string) =>
    path.includes("status=approved")
      ? [{ ...ROW, status: "approved", current_tier: "premium" }]
      : []
  );
  open();
  fireEvent.click(await screen.findByText("Accepted"));
  expect(await screen.findByText("anna@example.com")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Accept" })).toBeNull();
});

test("where plans are not asked for it says so and asks nothing", () => {
  on = false;
  open();
  expect(
    screen.getByText("Plans are not asked for in this environment.")
  ).toBeInTheDocument();
  expect(get).not.toHaveBeenCalled();
});
