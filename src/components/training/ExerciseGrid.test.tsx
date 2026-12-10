import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import messages from "../../../messages/en.json";
import { coverUrl } from "@/lib/exercises/catalogue";
import { ExerciseGrid } from "./ExerciseGrid";

const get = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (p: string) => get(p) },
}));

const GATE = {
  slug: "garden-gate",
  version: "0.2.0",
  title: { en: "The garden gate" },
  summary: { en: "Keep the fox out." },
  paradigm: "go-no-go",
  domains: ["inhibition"],
  eeg_ready: true,
  sensory: {},
  base_url: "https://ex.test/exercises/garden-gate/0.2.0/",
  entry: "index.html",
  cover: "cover.webp",
};

afterEach(() => {
  cleanup();
  get.mockReset();
});

function renderGrid() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={client}>
        <ExerciseGrid base="/exercises" />
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
}

test("a card shows the game's own cover beside its name, and one Play", async () => {
  get.mockResolvedValue([GATE, { ...GATE, slug: "old-one", cover: null }]);
  const { container } = renderGrid();
  expect(await screen.findAllByText("The garden gate")).toHaveLength(2);
  const covers = container.querySelectorAll("img");
  // the package without a cover is a card all the same
  expect(covers).toHaveLength(1);
  expect(covers[0].getAttribute("src")).toBe(
    "https://ex.test/exercises/garden-gate/0.2.0/cover.webp"
  );
  // decorative: the title names the exercise, a reader does not hear it twice
  expect(covers[0].getAttribute("alt")).toBe("");
  expect(
    screen
      .getAllByRole("link", { name: /The garden gate/ })[0]
      .getAttribute("href")
  ).toContain("/exercises/garden-gate");
});

test("where the files are not served there is no cover and no Play", async () => {
  get.mockResolvedValue([{ ...GATE, base_url: null }]);
  const { container } = renderGrid();
  await screen.findByText("The garden gate");
  expect(container.querySelector("img")).toBeNull();
  expect(screen.queryByRole("link")).toBeNull();
});

test("a cover's address is the package's own, or nothing", () => {
  expect(coverUrl(GATE)).toBe(
    "https://ex.test/exercises/garden-gate/0.2.0/cover.webp"
  );
  expect(coverUrl({ base_url: GATE.base_url, cover: null })).toBeNull();
  expect(coverUrl({ base_url: null, cover: "cover.webp" })).toBeNull();
  expect(coverUrl({ base_url: "not a url", cover: "cover.webp" })).toBeNull();
});
