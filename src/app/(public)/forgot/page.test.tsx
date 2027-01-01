/** The password forgotten: asking for the link. */
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../../messages/en.json";
import { refusal, renderApp } from "@/test/person";
import ForgotPage from "./page";

const post = vi.fn();
let config: Record<string, unknown> = {};
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { post: (...a: unknown[]) => post(...a), get: async () => config },
}));

const words = en.public.forgot;

beforeEach(() => {
  post.mockReset();
  config = {};
});
afterEach(cleanup);

function ask(address: string) {
  fireEvent.change(screen.getByLabelText(words.email), {
    target: { value: address },
  });
  fireEvent.click(screen.getByRole("button", { name: words.submit }));
}

test("once asked, what to do next, and what it means when nothing arrives", async () => {
  post.mockResolvedValue({ status: "sent" });
  renderApp(<ForgotPage />);
  ask("ada@example.com");
  const title = await screen.findByRole("heading", { name: words.sent.title });
  expect(document.activeElement).toBe(title);
  expect(post).toHaveBeenCalledWith("auth/password/forgot", {
    email: "ada@example.com",
    locale: "en",
  });
  for (const line of [words.sent.hour, words.sent.nothing, words.sent.open])
    expect(screen.getByText(line)).toBeTruthy();
  expect(screen.getByText(/ada@example\.com/)).toBeTruthy();
  // another address
  fireEvent.click(screen.getByRole("button", { name: words.sent.again }));
  expect(screen.getByLabelText(words.email)).toBeTruthy();
});

test("an address that is not one is said before anything is sent", async () => {
  renderApp(<ForgotPage />);
  ask("ada");
  expect(await screen.findByText(en.common.validation.email)).toBeTruthy();
  expect(post).not.toHaveBeenCalled();
});

test("too many requests: wait, and the form is still there", async () => {
  post.mockRejectedValue(refusal(429, "rate_limited"));
  renderApp(<ForgotPage />);
  ask("ada@example.com");
  expect(await screen.findByText(words.tooMany)).toBeTruthy();
  expect(screen.queryByText(words.sent.title)).toBeNull();
});

test("whom to call, signed out too, and nothing when there is nobody", async () => {
  const view = renderApp(<ForgotPage />);
  await waitFor(() => expect(screen.getByText(words.back)).toBeTruthy());
  expect(screen.queryByText(en.support.title)).toBeNull();
  view.unmount();
  config = { support_phone: null, support_email: "help@example.com" };
  renderApp(<ForgotPage />);
  const write = await screen.findByRole("link", { name: /help@example\.com/ });
  expect(write.getAttribute("href")).toBe("mailto:help@example.com");
});
