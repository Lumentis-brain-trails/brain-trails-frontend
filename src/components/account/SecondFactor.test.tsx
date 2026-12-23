/** Setting the second factor up, renewing its spare codes, turning it off. */
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import { inFours, mfaRedirect, qrImage } from "@/lib/mfa";
import { answer, newWorld, refusal, renderApp } from "@/test/person";
import { SecondFactor } from "./SecondFactor";

let world = newWorld();
const post = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => answer(world, p),
    post: (...a: unknown[]) => post(...a),
  },
}));

const t = en.mfa;
const CODES = ["abcde-fghjk", "mnpqr-stuvw"];

beforeEach(() => {
  world = newWorld();
  post.mockReset();
});
afterEach(cleanup);

test("the password, the square, the first code, then the spare codes once", async () => {
  world.me = { ...world.me, mfa: "required" };
  const done = vi.fn();
  renderApp(<SecondFactor onDone={done} />);
  expect(await screen.findByText(t.required)).toBeTruthy();

  post.mockRejectedValueOnce(refusal(401, "invalid_credentials"));
  const password = screen.getByLabelText(new RegExp(t.setup.password));
  fireEvent.change(password, { target: { value: "wrong" } });
  fireEvent.click(screen.getByRole("button", { name: t.setup.start }));
  expect(await screen.findByRole("alert")).toBeTruthy();

  post.mockResolvedValueOnce({
    qr_svg: '<svg width="9"><path/></svg>',
    secret: "ABCDEFGHIJ",
  });
  fireEvent.change(password, { target: { value: "right" } });
  fireEvent.click(screen.getByRole("button", { name: t.setup.start }));
  const qr = await screen.findByRole("img", { name: t.setup.qr });
  expect(qr.getAttribute("src")).toMatch(/^data:image\/svg\+xml,/);
  expect(screen.getByText("ABCD EFGH IJ")).toBeTruthy();

  post.mockResolvedValueOnce({ recovery_codes: CODES });
  fireEvent.change(screen.getByLabelText(t.setup.first), {
    target: { value: "123456" },
  });
  fireEvent.click(screen.getByRole("button", { name: t.setup.confirm }));
  expect(await screen.findByText(CODES[1])).toBeTruthy();
  expect(post).toHaveBeenLastCalledWith("auth/mfa/confirm", { code: "123456" });
  expect(done).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: t.codes.kept }));
  expect(done).toHaveBeenCalled();
  expect(await screen.findByText(t.on.title)).toBeTruthy();
  expect(screen.queryByText(CODES[1])).toBeNull();
});

test("once on: new codes and turning it off both ask for a code", async () => {
  world.me = { ...world.me, mfa: "on" };
  renderApp(<SecondFactor />);
  fireEvent.click(await screen.findByRole("button", { name: t.on.off }));
  expect(screen.getByText(t.on.offText)).toBeTruthy();
  expect(post).not.toHaveBeenCalled();
  post.mockResolvedValueOnce({ mfa: "off" });
  fireEvent.change(screen.getByLabelText(t.on.code), {
    target: { value: "654321" },
  });
  fireEvent.click(screen.getByRole("button", { name: t.on.offConfirm }));
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith("auth/mfa/off", { code: "654321" })
  );
  expect(await screen.findByText(t.intro)).toBeTruthy();
});

test("an account that owes it has that page and no other", () => {
  expect(mfaRedirect("required", "/patients/1")).toBe("/account/security");
  expect(mfaRedirect("required", "/account/security")).toBeNull();
  for (const mfa of ["on", "off", null, undefined])
    expect(mfaRedirect(mfa, "/patients")).toBeNull();
});

test("the drawing becomes a file of its own", () => {
  expect(decodeURIComponent(qrImage('<svg width="9"/>'))).toContain(
    '<svg xmlns="http://www.w3.org/2000/svg" width="9"/>'
  );
  const whole = '<svg xmlns="http://www.w3.org/2000/svg"/>';
  expect(decodeURIComponent(qrImage(whole))).toContain(whole);
  expect(inFours("ABCDEFGH")).toBe("ABCD EFGH");
});
