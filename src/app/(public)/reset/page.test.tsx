/** The password forgotten: the page the email opens. */
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../../messages/en.json";
import { refusal, renderApp } from "@/test/person";
import { RESET_TOKEN_KEY, forgetResetToken } from "@/lib/resetToken";
import ResetPage from "./page";

const post = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { post: (...a: unknown[]) => post(...a), get: async () => ({}) },
}));
let query = "";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(query),
}));

const words = en.public.reset;
const TOKEN = "t".repeat(43);

beforeEach(() => {
  post.mockReset();
  query = `token=${TOKEN}`;
  window.history.replaceState(null, "", `/reset?${query}`);
});
afterEach(() => {
  cleanup();
  forgetResetToken();
});

async function save(password: string) {
  fireEvent.change(await screen.findByLabelText(new RegExp(words.password)), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole("button", { name: words.submit }));
}

test("a new password, then where to go: the app on the phone, or here", async () => {
  post.mockResolvedValue({ status: "changed" });
  renderApp(<ResetPage />);
  await save("a good long one");
  expect(await screen.findByText(words.done.title)).toBeTruthy();
  expect(post).toHaveBeenCalledWith("auth/password/reset", {
    token: TOKEN,
    password: "a good long one",
  });
  expect(screen.getByText(words.done.phone)).toBeTruthy();
  expect(
    screen.getByRole("link", { name: words.done.signIn }).getAttribute("href")
  ).toBe("/login");
  // used: neither the address nor the tab has it any more
  expect(window.location.search).toBe("");
  expect(window.sessionStorage.getItem(RESET_TOKEN_KEY)).toBeNull();
});

test("the same rule as registration, said before anything is sent", async () => {
  renderApp(<ResetPage />);
  await save("short");
  expect(
    await screen.findByRole("alert").then((alert) => alert.textContent)
  ).toBe(words.tooShort.replace("{min}", "10"));
  expect(post).not.toHaveBeenCalled();
});

test("what is written can be read, and hidden again", async () => {
  renderApp(<ResetPage />);
  const field = await screen.findByLabelText<HTMLInputElement>(
    new RegExp(words.password)
  );
  expect(field.type).toBe("password");
  fireEvent.click(screen.getByRole("button", { name: en.public.login.show }));
  expect(field.type).toBe("text");
});

test("a link that no longer works leads to a new one", async () => {
  post.mockRejectedValue(refusal(400, "invalid_token"));
  renderApp(<ResetPage />);
  await save("a good long one");
  expect(await screen.findByText(words.refused.title)).toBeTruthy();
  expect(
    screen.getByRole("link", { name: words.askAgain }).getAttribute("href")
  ).toBe("/forgot");
  expect(window.sessionStorage.getItem(RESET_TOKEN_KEY)).toBeNull();
});

test("opened without its token, it says where the link is", async () => {
  query = "";
  renderApp(<ResetPage />);
  expect(await screen.findByText(words.missing.title)).toBeTruthy();
  expect(screen.queryByLabelText(new RegExp(words.password))).toBeNull();
});

test("a server that fails, or refuses the password, leaves the form as it was", async () => {
  post.mockRejectedValueOnce(new TypeError("offline"));
  renderApp(<ResetPage />);
  await save("a good long one");
  expect(await screen.findByText(en.errors.network)).toBeTruthy();
  post.mockRejectedValueOnce(refusal(422, "validation_error"));
  await save("a good long one");
  expect(await screen.findByText(words.passwordRefused)).toBeTruthy();
  expect(
    screen.getByLabelText<HTMLInputElement>(new RegExp(words.password)).value
  ).toBe("a good long one");
});
