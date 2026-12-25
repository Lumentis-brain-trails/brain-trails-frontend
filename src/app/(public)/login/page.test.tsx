/** Signing in, with and without a second factor. */
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../../messages/en.json";
import { refusal, renderApp } from "@/test/person";
import LoginPage from "./page";

const login = vi.fn();
let config: Record<string, unknown> = {};
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { login: (...a: unknown[]) => login(...a), get: async () => config },
}));
const push = vi.fn();
let address = new URLSearchParams();
vi.mock("next/navigation", () => ({
  usePathname: () => "/login",
  useRouter: () => ({ push }),
  useSearchParams: () => address,
}));

const words = en.public.login;

beforeEach(() => {
  login.mockReset();
  push.mockClear();
  address = new URLSearchParams();
  config = {};
});
afterEach(cleanup);

async function signIn() {
  renderApp(<LoginPage />);
  fireEvent.change(await screen.findByLabelText(words.email), {
    target: { value: "ada@example.com" },
  });
  fireEvent.change(screen.getByLabelText(words.password), {
    target: { value: "correct horse" },
  });
  fireEvent.click(screen.getByRole("button", { name: words.submit }));
}

test.each([
  ["/account/plan?outcome=success", "/account/plan?outcome=success"],
  ["https://evil.example/login", "/today"],
  ["//evil.example", "/today"],
  ["/\\evil.example", "/today"],
])("asked to go on to %s, the sign-in leads to %s", async (from, to) => {
  address = new URLSearchParams({ from });
  login.mockResolvedValue({ status: "ok" });
  await signIn();
  await waitFor(() => expect(push).toHaveBeenCalledWith(to));
  expect(push).toHaveBeenCalledTimes(1);
});

test("without a second factor, the password is enough", async () => {
  login.mockResolvedValue({ status: "ok" });
  await signIn();
  await waitFor(() => expect(push).toHaveBeenCalledWith("/today"));
  expect(login).toHaveBeenCalledWith("ada@example.com", "correct horse", {
    code: undefined,
    keepSignedIn: true,
  });
});

test("the address and the password are each named by a label that points at them", async () => {
  renderApp(<LoginPage />);
  await screen.findByLabelText(words.email);
  for (const [type, name] of [
    ["email", words.email],
    ["password", words.password],
  ]) {
    const field = document.querySelector(`input[type="${type}"]`)!;
    expect(field.id).not.toBe("");
    // by reference, not only by standing inside the label
    const label = document.querySelector(`label[for="${field.id}"]`);
    expect(label?.textContent).toContain(name);
  }
});

test("the code is asked on the same page and goes with the password", async () => {
  login.mockRejectedValueOnce(refusal(401, "mfa_code_required"));
  await signIn();
  const field = await screen.findByLabelText(new RegExp(words.code.app));
  // being asked is not a mistake
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByLabelText(words.password)).toBeNull();

  login.mockRejectedValueOnce(refusal(401, "mfa_code_invalid"));
  fireEvent.change(field, { target: { value: "123 456" } });
  fireEvent.click(screen.getByRole("button", { name: words.submit }));
  expect(await screen.findByText(en.auth.status.mfa_code_invalid)).toBeTruthy();
  expect(login).toHaveBeenLastCalledWith("ada@example.com", "correct horse", {
    code: "123 456",
    keepSignedIn: true,
  });
  expect((field as HTMLInputElement).value).toBe("");

  // no phone at hand: a spare code in the same place
  login.mockResolvedValueOnce({ status: "ok" });
  fireEvent.click(screen.getByRole("button", { name: words.code.noPhone }));
  fireEvent.change(screen.getByLabelText(new RegExp(words.code.spare)), {
    target: { value: "abcde-fghjk" },
  });
  fireEvent.click(screen.getByRole("button", { name: words.submit }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/today"));
});

test("too many wrong codes: how long to wait", async () => {
  login.mockRejectedValueOnce(refusal(401, "mfa_code_required"));
  await signIn();
  login.mockRejectedValueOnce(refusal(429, "mfa_locked"));
  fireEvent.change(await screen.findByLabelText(new RegExp(words.code.app)), {
    target: { value: "000000" },
  });
  fireEvent.click(screen.getByRole("button", { name: words.submit }));
  expect(await screen.findByText(en.auth.status.mfa_locked)).toBeTruthy();
});

test("whom to call: only when there is somebody", async () => {
  const view = renderApp(<LoginPage />);
  await screen.findByLabelText(words.email);
  expect(screen.queryByText(en.support.title)).toBeNull();
  view.unmount();
  config = { support_phone: "+39 02 123 45 67", support_email: null };
  renderApp(<LoginPage />);
  const call = await screen.findByRole("link", { name: /\+39 02 123 45 67/ });
  expect(call.getAttribute("href")).toBe("tel:+39021234567");
  expect(screen.queryByText(en.support.write)).toBeNull();
});

test("the password can be read while it is written, and hidden again", async () => {
  renderApp(<LoginPage />);
  const field = (await screen.findByLabelText(
    words.password
  )) as HTMLInputElement;
  expect(field.type).toBe("password");
  fireEvent.click(screen.getByRole("button", { name: en.public.login.show }));
  expect(field.type).toBe("text");
  fireEvent.click(screen.getByRole("button", { name: en.public.login.hide }));
  expect(field.type).toBe("password");
});

test("on a computer other people use, the sign-in is not kept", async () => {
  login.mockResolvedValue({ status: "ok" });
  renderApp(<LoginPage />);
  const keep = await screen.findByRole("checkbox", {
    name: new RegExp(words.keep),
  });
  expect((keep as HTMLInputElement).checked).toBe(true);
  fireEvent.click(keep);
  fireEvent.change(screen.getByLabelText(words.email), {
    target: { value: "ada@example.com" },
  });
  fireEvent.change(screen.getByLabelText(words.password), {
    target: { value: "correct horse" },
  });
  fireEvent.click(screen.getByRole("button", { name: words.submit }));
  await waitFor(() =>
    expect(login).toHaveBeenCalledWith("ada@example.com", "correct horse", {
      code: undefined,
      keepSignedIn: false,
    })
  );
});

test("whoever forgot the password finds the way", async () => {
  renderApp(<LoginPage />);
  const link = await screen.findByRole("link", { name: words.forgot });
  expect(link.getAttribute("href")).toBe("/forgot");
});
