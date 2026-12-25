import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, test, vi } from "vitest";
import { ApiRequestError } from "@/lib/api";
import { clearRoundOutbox, deliverRounds, roundsHeld } from "@/lib/roundOutbox";
import { keepAccount } from "@/lib/whose";
import { keepLevel, keepRound, reportsSettled } from "./keep";
import type { RoundIn } from "./rounds";
import { useReportsRead } from "./useReportsRead";
import { useRoundsDelivery } from "./useRoundsDelivery";

const post = vi.fn();
const put = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    post: (...a: unknown[]) => post(...a),
    put: (...a: unknown[]) => put(...a),
  },
}));
const answer = (status: number) =>
  new ApiRequestError(status, { code: "x", message: "x" });
const ROUND = {
  at: new Date().toISOString(),
  level: 3,
  stars: 2,
} as unknown as RoundIn;

beforeEach(() => {
  keepAccount({ account: "ada", open: false });
  clearRoundOutbox();
  post.mockReset().mockResolvedValue({});
  put.mockReset().mockResolvedValue({});
});

test("a round and its level go at once, and nothing stays here", async () => {
  keepRound("cucina", ROUND);
  keepLevel("cucina", 3);
  await reportsSettled();
  expect(post).toHaveBeenCalledWith("me/exercise-rounds/cucina", ROUND);
  expect(put).toHaveBeenCalledWith("me/exercise-levels/cucina", { level: 3 });
  expect(roundsHeld()).toBe(0);
});

test.each([
  ["no connection", new TypeError("network"), 2],
  ["a sign-in that ran out", answer(401), 2],
  ["a server not well", answer(503), 2],
  ["a refusal", answer(422), 0],
])("%s: what stays here for later", async (_name, error, held) => {
  post.mockRejectedValue(error);
  put.mockRejectedValue(error);
  keepRound("cucina", ROUND);
  keepLevel("cucina", 3);
  await reportsSettled();
  expect(roundsHeld()).toBe(held);
});

function client() {
  const queryClient = new QueryClient();
  const asked = vi.spyOn(queryClient, "invalidateQueries");
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { asked, wrapper };
}

test("what was held goes when the connection is back, and what it changes is read again", async () => {
  post.mockRejectedValue(new TypeError("network"));
  keepRound("cucina", ROUND);
  await reportsSettled();
  const { asked, wrapper } = client();
  const { unmount } = renderHook(() => useRoundsDelivery(true), { wrapper });
  await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(2));
  await deliverRounds();
  expect(roundsHeld()).toBe(1);
  expect(asked).not.toHaveBeenCalled();

  post.mockResolvedValue({});
  act(() => void window.dispatchEvent(new Event("online")));
  await vi.waitFor(() => expect(roundsHeld()).toBe(0));
  await vi.waitFor(() =>
    expect(asked).toHaveBeenCalledWith({ queryKey: ["me"] })
  );
  unmount();
});

test("outside the person's room nothing is sent", async () => {
  post.mockRejectedValue(new TypeError("network"));
  keepRound("cucina", ROUND);
  await reportsSettled();
  const { wrapper } = client();
  renderHook(() => useRoundsDelivery(false), { wrapper });
  act(() => void window.dispatchEvent(new Event("online")));
  expect(post).toHaveBeenCalledTimes(1);
});

test("the stars and the week are asked again only once the round has arrived", async () => {
  let arrive = () => {};
  post.mockReturnValue(new Promise<void>((done) => (arrive = done)));
  keepRound("cucina", ROUND);
  const { asked, wrapper } = client();
  const { result } = renderHook(() => useReportsRead(), { wrapper });
  result.current();
  await new Promise((r) => setTimeout(r, 0));
  expect(asked).not.toHaveBeenCalled();
  arrive();
  await vi.waitFor(() => expect(asked).toHaveBeenCalledTimes(3));
});
