/**
 * Two people, one browser: what one of them left to be sent is never sent for the other.
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ApiRequestError } from "@/lib/api";
import { signIn } from "./account";
import { leaveForPayment, takeBuying } from "./billing";
import { isPutOff, putOff } from "./clinic";
import { keepRound, reportsSettled } from "./exercises/keep";
import type { RoundIn } from "./exercises/rounds";
import { useRoundsDelivery } from "./exercises/useRoundsDelivery";
import { JOIN_TOKEN_KEY, rememberJoinToken } from "./joinToken";
import { readMe } from "./me";
import { deliverRounds, holdLevel, holdRound, roundsHeld } from "./roundOutbox";
import {
  OUTBOX_KEY,
  deliverOutbox,
  heldEndings,
  holdEnding,
  useOutboxDelivery,
} from "./sessionOutbox";
import { useSignOut } from "./signOut";
import { accountHere } from "./whose";

const login = vi.fn();
const post = vi.fn();
const put = vi.fn();
const get = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    login: (...a: unknown[]) => login(...a),
    logout: async () => ({ status: "ok" }),
    post: (...a: unknown[]) => post(...a),
    put: (...a: unknown[]) => put(...a),
    get: (...a: unknown[]) => get(...a),
  },
}));

const ending = (sessionId: string) => ({
  sessionId,
  summary: { "1-cucina": { level: 3 } },
  aborted: false,
  progress: {},
  events: [],
});
const ROUND = { id: "r1", level: 3, stars: 2 } as unknown as RoundIn;
const sent = () => [...post.mock.calls, ...put.mock.calls].map(([p]) => p);

const enter = (account: string | null) => {
  login.mockResolvedValueOnce({ status: "ok", account });
  return signIn("x@example.com", "pw-long-enough");
};
const deliver = async () => {
  await deliverOutbox();
  await deliverRounds();
};
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    {children}
  </QueryClientProvider>
);

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  for (const call of [login, post, put, get]) call.mockReset();
  post.mockResolvedValue({});
  put.mockResolvedValue({});
});

describe("A's sign-in runs out with things held, and B signs in", () => {
  beforeEach(async () => {
    await enter("A");
    holdRound("cucina", ROUND);
    holdLevel("cucina", 3);
    holdEnding(ending("s-A"));
  });

  test("nothing of A's is sent for B; when A is back, it is", async () => {
    await enter("B");
    expect(accountHere()).toBe("B");
    await deliver();
    expect(sent()).toEqual([]);
    expect(heldEndings()).toEqual([]);

    await enter("A");
    await deliver();
    expect(sent().sort()).toEqual([
      "me/exercise-levels/cucina",
      "me/exercise-rounds/cucina",
      "sessions/s-A/finish",
    ]);
    expect(window.localStorage.getItem(OUTBOX_KEY)).toBeNull();
    expect(roundsHeld()).toBe(0);
  });

  test("B's own go, and B signing out leaves A's where they are", async () => {
    await enter("B");
    holdEnding(ending("s-B"));
    await deliver();
    expect(sent()).toEqual(["sessions/s-B/finish"]);
    holdEnding(ending("s-B2"));
    holdLevel("pranzo", 2);
    const { result } = renderHook(() => useSignOut(), { wrapper });
    await act(() => result.current());

    post.mockClear();
    await enter("A");
    await deliver();
    expect(sent().sort()).toEqual([
      "me/exercise-levels/cucina",
      "me/exercise-rounds/cucina",
      "sessions/s-A/finish",
    ]);
  });

  test("while a sign-in is under way, or its answer never came, nothing is sent", async () => {
    let answer: (value: unknown) => void = () => {};
    login.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const entering = signIn("b@example.com", "pw-long-enough");
    expect(accountHere()).toBeNull();
    await deliver();
    expect(sent()).toEqual([]);
    answer({ status: "ok", account: "B" });
    await entering;

    login.mockRejectedValueOnce(new TypeError("offline"));
    await expect(signIn("a@example.com", "x")).rejects.toThrow("offline");
    await deliver();
    expect(sent()).toEqual([]);
    // only the server can tell who came in
    get.mockResolvedValue({ id: "A" });
    await readMe();
    await deliver();
    expect(sent()).toHaveLength(3);
  });

  test("a wrong password changes nothing", async () => {
    login.mockRejectedValueOnce(
      new ApiRequestError(401, { code: "invalid_credentials", message: "" })
    );
    await expect(signIn("a@example.com", "x")).rejects.toThrow();
    expect(accountHere()).toBe("A");
    await deliver();
    expect(sent()).toHaveLength(3);
  });

  test("somebody else found by `/auth/me` counts as a change too", async () => {
    get.mockResolvedValue({ id: "B" });
    await readMe();
    expect(accountHere()).toBe("B");
    await deliver();
    expect(sent()).toEqual([]);
  });

  test("an answer about A that arrives after B signed in is not taken for B", async () => {
    let answer: (value: unknown) => void = () => {};
    get.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const reading = readMe();
    await enter("B");
    answer({ id: "A" });
    await reading;
    expect(accountHere()).toBe("B");
  });

  test("B arriving halfway through a delivery stops it, and a refusal keeps A's", async () => {
    post.mockImplementation(async () => {
      await enter("B");
      throw new ApiRequestError(404, { code: "not_found", message: "" });
    });
    await deliverOutbox();
    expect(sent()).toEqual(["sessions/s-A/finish"]);
    post.mockReset().mockResolvedValue({});
    await enter("A");
    await deliver();
    expect(sent()).toContain("sessions/s-A/finish");
  });

  test("a round of A's that fails after B signed in is still A's", async () => {
    let fail: (value: unknown) => void = () => {};
    post.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    keepRound("memoria", { ...ROUND, id: "r2" } as RoundIn);
    await enter("B");
    fail(new TypeError("offline"));
    await reportsSettled();
    expect(roundsHeld()).toBe(0);
    await enter("A");
    expect(roundsHeld()).toBe(3);
  });
});

describe("what was kept before accounts were", () => {
  const before = () => {
    window.localStorage.setItem(
      OUTBOX_KEY,
      JSON.stringify([{ ...ending("s-old"), heldAt: Date.now() }])
    );
    // as the round outbox wrote it then
    window.localStorage.setItem(
      "bt-round-outbox",
      JSON.stringify({
        rounds: [{ slug: "cucina", round: ROUND, heldAt: Date.now() }],
        levels: { cucina: 3 },
      })
    );
  };

  test("whoever was signed in is learnt from `/auth/me`, and it is theirs", async () => {
    before();
    await deliverOutbox();
    expect(sent()).toEqual([]);
    const { result } = renderHook(() => useOutboxDelivery(), { wrapper });
    await waitFor(() => expect(result.current).toBe(true));
    expect(sent()).toEqual([]);
    // known now: it goes by itself
    get.mockResolvedValue({ id: "A" });
    await act(() => readMe());
    await waitFor(() => expect(sent()).toEqual(["sessions/s-old/finish"]));
    renderHook(() => useRoundsDelivery(true), { wrapper });
    await waitFor(() => expect(sent()).toHaveLength(3));
  });

  test("after a sign-in nobody can say whose it is: it is forgotten", async () => {
    before();
    await enter("B");
    await deliver();
    expect(sent()).toEqual([]);
    expect(window.localStorage.getItem(OUTBOX_KEY)).toBeNull();
    expect(roundsHeld()).toBe(0);
  });
});

test("another account is asked afresh; an invitation half opened stays", async () => {
  vi.stubGlobal("location", { assign: vi.fn() });
  await enter("A");
  putOff("v2");
  leaveForPayment("https://pay.example/x", "pro");
  rememberJoinToken("k".repeat(32));
  await enter("A"); // the same person, signed in again
  expect(isPutOff("v2")).toBe(true);
  await enter("B");
  expect(isPutOff("v2")).toBe(false);
  expect(takeBuying()).toBeNull();
  expect(window.sessionStorage.getItem(JOIN_TOKEN_KEY)).not.toBeNull();
  vi.unstubAllGlobals();
});

test("rounds go again once it is known who is here", async () => {
  await enter("A");
  holdRound("cucina", ROUND);
  await enter("B");
  renderHook(() => useRoundsDelivery(true), { wrapper });
  await act(() => enter("A"));
  await waitFor(() => expect(sent()).toEqual(["me/exercise-rounds/cucina"]));
});
