import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import messages from "../../../messages/en.json";
import { GAME_SLUGS } from "@/components/coins/games";
import { ExercisePlay } from "./ExercisePlay";
import { leadsTo } from "@/test/leads";

const get = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
}));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: { get: (p: string) => get(p) },
}));

const seen: { config?: unknown; pausable?: boolean } = {};
vi.mock("@/components/protocol/kinds/ExerciseTask", () => ({
  exerciseTaskKind: {
    Renderer: (ctx: {
      config: unknown;
      pausable?: boolean;
      onComplete: (result: {
        stepId: string;
        taskKind: string;
        summary: Record<string, unknown>;
      }) => void;
    }) => {
      seen.config = ctx.config;
      seen.pausable = ctx.pausable;
      const end = (summary: Record<string, unknown>) =>
        ctx.onComplete({ stepId: "practice", taskKind: "exercise", summary });
      return (
        <>
          <button type="button" onClick={() => end({ d_prime: 2, level: 4 })}>
            end of round
          </button>
          <button type="button" onClick={() => end({ left: true })}>
            leave the game
          </button>
        </>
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
  seen.pausable = undefined;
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

test("every game says there is no clock, but the lunch, whose bar empties", async () => {
  for (const slug of GAME_SLUGS) {
    get.mockResolvedValue({ ...DETAIL, slug });
    renderPlay({ slug });
    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
    expect(screen.queryAllByText(messages.training.play.calm)).toHaveLength(
      slug === "pranzo" ? 0 : 1
    );
    cleanup();
  }
});

test("the page says it is the instructions, and which game's", async () => {
  get.mockResolvedValue({ ...DETAIL, slug: "cucina" });
  renderPlay({ slug: "cucina" });
  expect(
    await screen.findByRole("heading", {
      level: 1,
      name: messages.training.play.instructions,
    })
  ).toBeTruthy();
  expect(
    screen.getByText(`The garden gate · ${messages.glass.area.cucina}`)
  ).toBeTruthy();
  const start = screen.getByRole("button", {
    name: messages.training.play.start,
  });
  expect(start.dataset.kind).toBe("sun");
  expect(
    screen.getByRole("link", { name: messages.glass.nav.home })
  ).toBeTruthy();
});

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
  leadsTo(push, messages.training.play.done, "/home");

  fireEvent.click(
    screen.getByRole("button", { name: messages.training.play.again })
  );
  expect(screen.getByRole("button", { name: "end of round" })).toBeTruthy();
});

test("the person may pause; leaving the game leads back to its start, not to a well done", async () => {
  get.mockResolvedValue(DETAIL);
  renderPlay();
  await screen.findByText("The garden gate");
  fireEvent.click(
    screen.getByRole("button", { name: messages.training.play.start })
  );
  expect(seen.pausable).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "leave the game" }));
  expect(screen.queryByText(messages.training.play.doneTitle)).toBeNull();
  expect(
    screen.getByRole("button", { name: messages.training.play.start })
  ).toBeTruthy();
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
    await screen.findByRole("button", { name: messages.training.play.back })
  ).toBeTruthy();
});
