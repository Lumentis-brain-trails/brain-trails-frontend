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
import type { FrankPrefsOut } from "@/lib/frankMessages";
import { FrankMessagesCard } from "./FrankMessagesCard";

const get = vi.fn();
const put = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => get(p),
    put: (p: string, b?: unknown) => put(p, b),
    post: vi.fn(),
  },
}));

const prefs: FrankPrefsOut = {
  enabled: true,
  days: [1, 3, 5],
  at: "10:00:00",
  timezone: "Europe/Rome",
  email: true,
  push: false,
  quiet_start: "21:00:00",
  quiet_end: "08:00:00",
  unsubscribed: [],
  kinds: ["frank_welcome", "weekly_recap", "reminder"],
};

function renderCard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <IntlEn>
      <QueryClientProvider client={client}>
        <FrankMessagesCard />
      </QueryClientProvider>
    </IntlEn>
  );
}

beforeEach(() => {
  get.mockReset();
  put.mockReset();
  get.mockImplementation((path: string) =>
    Promise.resolve(
      path === "me/push"
        ? { enabled: false, public_key: null, subscriptions: 0 }
        : prefs
    )
  );
  put.mockImplementation((_p: string, body: object) =>
    Promise.resolve({ ...prefs, ...body })
  );
});
afterEach(() => cleanup());

test("a training day is added and the whole preference saved", async () => {
  renderCard();
  const tuesday = await screen.findByRole("button", { name: "Tue" });
  expect(tuesday.getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(tuesday);
  await waitFor(() => expect(put).toHaveBeenCalled());
  const [path, body] = put.mock.calls[0];
  expect(path).toBe("me/notification-prefs");
  expect(body.days).toEqual([1, 2, 3, 5]);
  expect(body.at).toBe("10:00");
  expect(body).not.toHaveProperty("kinds");
});

test("a kind turned off is listed as unsubscribed", async () => {
  renderCard();
  fireEvent.click(await screen.findByLabelText("Weekly recap"));
  await waitFor(() => expect(put).toHaveBeenCalled());
  expect(put.mock.calls[0][1].unsubscribed).toEqual(["weekly_recap"]);
});

test("push is not offered where the backend has no keys", async () => {
  renderCard();
  await screen.findByText("Email");
  expect(screen.queryByText("Notifications on this device")).toBeNull();
});

test("nothing shows while Frank is off here", async () => {
  get.mockResolvedValue({ ...prefs, enabled: false });
  const view = renderCard();
  await new Promise((r) => setTimeout(r, 0));
  expect(view.container.textContent).toBe("");
});
