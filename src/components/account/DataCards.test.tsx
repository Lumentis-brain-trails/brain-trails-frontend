import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import { ToastProvider } from "@/components/Toast";
import { answer, patientWorld, refusal, renderApp } from "@/test/person";
import { DataCards } from "./DataCards";

const world = patientWorld();
const erase = vi.fn(async (...sent: unknown[]): Promise<unknown> => sent);
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => answer(world, p),
    delete: (...a: unknown[]) => erase(...a),
  },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/account/data",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
afterEach(cleanup);

test("a wrong password deletes nothing, says so, and is not there the next time", async () => {
  erase.mockRejectedValueOnce(refusal(401, "invalid_credentials"));
  renderApp(
    <ToastProvider>
      <DataCards client />
    </ToastProvider>
  );
  const open = async () => {
    fireEvent.click(
      await screen.findByRole("button", {
        name: new RegExp(en.account.data.delete),
      })
    );
    return within(await screen.findByRole("dialog"));
  };
  let sheet = await open();
  fireEvent.change(sheet.getByLabelText(en.account.delete.password), {
    target: { value: "not it" },
  });
  fireEvent.click(
    sheet.getByRole("button", { name: en.account.delete.confirm })
  );
  expect(
    await sheet.findByText(en.auth.status.invalid_credentials)
  ).toBeTruthy();
  fireEvent.click(sheet.getByRole("button", { name: en.account.delete.keep }));
  sheet = await open();
  expect(
    (sheet.getByLabelText(en.account.delete.password) as HTMLInputElement).value
  ).toBe("");
  expect(sheet.queryByText(en.auth.status.invalid_credentials)).toBeNull();
});
