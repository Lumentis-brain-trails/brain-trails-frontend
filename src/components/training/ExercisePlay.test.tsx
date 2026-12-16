import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import messages from "../../../messages/en.json";
import { ExercisePlay } from "./ExercisePlay";

const get = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (p: string) => get(p) },
}));

const seen: { config?: unknown } = {};
vi.mock("@/components/protocol/kinds/ExerciseTask", () => ({
  exerciseTaskKind: {
    Renderer: (ctx: { config: unknown; onComplete: () => void }) => {
      seen.config = ctx.config;
      return (
        <button type="button" onClick={() => ctx.onComplete()}>
          end of round
        </button>
      );
    },
  },
}));

const DETAIL = {
  slug: "garden-gate",
  version: "1.2.0",
  title: { en: "The garden gate", it: "Il cancello" },
  summary: { en: "Keep the fox out." },
  base_url: "https://ex.test/garden-gate/1.2.0/",
  entry: "index.html",
};

afterEach(() => {
  cleanup();
  get.mockReset();
  seen.config = undefined;
});

function renderPlay(props: Partial<Parameters<typeof ExercisePlay>[0]> = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={client}>
        <ExercisePlay slug="garden-gate" backHref="/home" {...props} />
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
}

test("one button starts the round; the end says well done and leads home", async () => {
  get.mockResolvedValue(DETAIL);
  renderPlay({ version: "1.2.0", level: 4 });
  expect(await screen.findByText("The garden gate")).toBeTruthy();
  expect(screen.getByText("Keep the fox out.")).toBeTruthy();
  expect(get).toHaveBeenCalledWith("exercises/garden-gate/1.2.0");

  fireEvent.click(
    screen.getByRole("button", { name: messages.training.play.start })
  );
  // the pinned version, and the carer's level as the round's fixed start
  expect(seen.config).toMatchObject({
    exercise: "garden-gate@1.2.0",
    level: 4,
  });
  fireEvent.click(screen.getByRole("button", { name: "end of round" }));
  expect(screen.getByText(messages.training.play.doneTitle)).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: messages.training.play.done })
      .getAttribute("href")
  ).toBe("/home");

  fireEvent.click(
    screen.getByRole("button", { name: messages.training.play.again })
  );
  expect(screen.getByRole("button", { name: "end of round" })).toBeTruthy();
});

test("without a version the latest is played, at the person's own level", async () => {
  get.mockResolvedValue(DETAIL);
  renderPlay();
  await screen.findByText("The garden gate");
  expect(get).toHaveBeenCalledWith("exercises/garden-gate");
  fireEvent.click(
    screen.getByRole("button", { name: messages.training.play.start })
  );
  expect(seen.config).not.toHaveProperty("level");
});

test("an exercise this environment cannot serve is said, not offered", async () => {
  get.mockResolvedValue({ ...DETAIL, base_url: null });
  renderPlay();
  expect(await screen.findByText(messages.training.play.notHere)).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: messages.training.play.start })
  ).toBeNull();
});

test("a failed load offers the way back", async () => {
  const { ApiRequestError } = await import("@/lib/api");
  get.mockRejectedValue(
    new ApiRequestError(404, { code: "not_found", message: "no" })
  );
  renderPlay();
  expect(
    await screen.findByRole("link", { name: messages.training.play.back })
  ).toBeTruthy();
});
