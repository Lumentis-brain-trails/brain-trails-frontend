import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import en from "../../../../../messages/en.json";
import it from "../../../../../messages/it.json";
import GalleryPage from "./page";

afterEach(cleanup);

function show(locale: "en" | "it") {
  const missing: string[] = [];
  const view = render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === "en" ? en : (it as typeof en)}
      timeZone="Europe/Rome"
      onError={(error) => missing.push(error.message)}
    >
      <GalleryPage />
    </NextIntlClientProvider>
  );
  return { ...view, missing };
}

// every piece of the language at once: slow on a machine busy with other tests
vi.setConfig({ testTimeout: 20_000 });

test.each(["en", "it"] as const)("every piece draws, in %s", (locale) => {
  const { container, missing } = show(locale);
  expect(missing).toEqual([]);
  expect(container.innerHTML).not.toMatch(/NaN|\p{Extended_Pictographic}/u);
  const ids = [...container.querySelectorAll("[id]")].map((e) => e.id);
  expect(new Set(ids).size).toBe(ids.length);
});

// It draws every piece of the glass look five times over: two seconds alone, past the
// usual 5 s with coverage on.
test("the switches at the top change the whole page", () => {
  const { container } = show("en");
  const root = container.querySelector<HTMLElement>('[data-skin="glass"]')!;
  const choose = (group: string, name: string) =>
    fireEvent.click(
      within(screen.getByRole("group", { name: group })).getByRole("radio", {
        name,
      })
    );
  choose("Text size", "Largest");
  choose("Light", "Evening");
  choose("Glass", "Solid");
  choose("Motion", "Still");
  expect(root.dataset).toMatchObject({
    text: "xlarge",
    light: "evening",
    transparency: "off",
    motion: "off",
  });
}, 20_000);
