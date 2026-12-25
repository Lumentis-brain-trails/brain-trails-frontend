/** What the download page says; the encryption itself is tested in `src/lib/download.test.ts`. */
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, test, vi } from "vitest";
import en from "../../../../messages/en.json";
import DownloadPage from "./page";

const lib = vi.hoisted(() => ({
  fetchAppFile: vi.fn(),
  keyFor: vi.fn(),
  download: vi.fn(),
}));
vi.mock("@/lib/download", async (original) => ({
  ...(await original<typeof import("@/lib/download")>()),
  ...lib,
}));
vi.mock("@/components/SupportContacts", () => ({
  SupportContacts: () => null,
}));

const words = en.public.download;
const open = () =>
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <DownloadPage />
    </NextIntlClientProvider>
  );

beforeEach(() => {
  vi.resetAllMocks();
  lib.fetchAppFile.mockResolvedValue({ name: "BrainTrails-0.5.0.apk" });
  URL.createObjectURL = vi.fn(() => "blob:app");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

test("asks for the password, says when it is wrong, then saves the file", async () => {
  open();
  expect(await screen.findByText(/Version 0\.5\.0/)).toBeInTheDocument();
  const go = screen.getByRole("button", { name: words.submit });
  fireEvent.click(go);
  expect(screen.getByText(words.problem.empty)).toBeInTheDocument();

  const field = screen.getByLabelText(words.password);
  fireEvent.change(field, { target: { value: "not this one" } });
  lib.keyFor.mockResolvedValueOnce(null);
  fireEvent.click(go);
  expect(await screen.findByText(words.problem.wrong)).toBeInTheDocument();
  expect(lib.download).not.toHaveBeenCalled();

  lib.keyFor.mockResolvedValue({});
  lib.download.mockRejectedValueOnce(new Error("part"));
  fireEvent.click(screen.getByRole("button", { name: words.submit }));
  expect(
    await screen.findByText(words.problem.interrupted)
  ).toBeInTheDocument();

  lib.download.mockResolvedValue(new Blob(["app"]));
  fireEvent.click(screen.getByRole("button", { name: words.submit }));
  expect(await screen.findByText(words.done)).toBeInTheDocument();
  expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledOnce();
});

test("with nothing published it says so and asks for nothing", async () => {
  lib.fetchAppFile.mockResolvedValue(null);
  open();
  expect(await screen.findByText(words.nothing)).toBeInTheDocument();
  expect(screen.queryByLabelText(words.password)).toBeNull();
});
