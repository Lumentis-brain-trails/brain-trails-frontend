/** The person's own words beside a page: kept as they are left, theirs alone. */
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import NotebookPage from "@/app/(app)/path/page/[page]/page";
import { act, Suspense } from "react";
import { ApiRequestError } from "@/lib/api";
import { resetStoryClockForTests } from "@/lib/story";
import { clearNotes } from "@/lib/storyNotes";
import { keepAccount } from "@/lib/whose";
import {
  type World,
  answer,
  answerPage,
  newWorld,
  renderApp,
  storyWorld,
} from "@/test/person";
import { StoryEnd } from "./SessionStory";
import { walkOf } from "@/story/walk";
import { useStory } from "@/lib/story";

let world: World = newWorld();
const get = vi.fn((path: string) => answer(world, path));
const put = vi.fn(async (path: string, body?: unknown): Promise<unknown> => {
  void body;
  return { path };
});
const del = vi.fn(async (path: string): Promise<unknown> => ({ path }));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => get(p),
    page: (p: string) => answerPage(world, p),
    put: (p: string, b?: unknown) => put(p, b),
    delete: (p: string) => del(p),
  },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/path",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

const NOW = new Date(2026, 11, 24, 10);
const t = en.story.note;
const NOTES = "me/story-notes";
const note = (page: number, text: string) => ({
  page,
  text,
  updated_at: "2026-12-20T10:00:00Z",
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  resetStoryClockForTests();
  world = storyWorld(4, NOW);
  world.features.story_notes = true;
  world.answers[NOTES] = [];
  for (const mock of [get, put, del]) mock.mockClear();
  put.mockImplementation(async () => ({}));
  window.localStorage.clear();
  clearNotes();
  keepAccount({ account: "u1", open: false });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function open(page = 2) {
  await act(async () => {
    renderApp(
      <Suspense>
        <NotebookPage params={Promise.resolve({ page: String(page) })} />
      </Suspense>
    );
  });
}
const field = () => screen.findByRole("textbox", { name: t.label });
const write = async (text: string) =>
  fireEvent.change(await field(), { target: { value: text } });

test("with the flag off nothing of it is shown and nothing is asked", async () => {
  world.features.story_notes = false;
  await open();
  expect(await screen.findByText(en.story.page.question)).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(get).not.toHaveBeenCalledWith(NOTES);
});

test("what is written is kept when the field is left, without pressing anything", async () => {
  await open();
  await write("The baker's boy, Nino.");
  fireEvent.blur(await field());
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith("me/story-notes/2", {
      text: "The baker's boy, Nino.",
    })
  );
});

test("gone on to another screen, or the tab closed: kept all the same", async () => {
  await open();
  await write("Halfway through a sent");
  cleanup();
  expect(put).toHaveBeenCalledTimes(1);
  put.mockClear();
  await open(3);
  await write("Closing the tab");
  act(() => void window.dispatchEvent(new Event("pagehide")));
  expect(window.localStorage.getItem("bt-story-notes-held")).toContain(
    "Closing the tab"
  );
});

test("a kept note is read on the paper, changed, and emptied to be taken away", async () => {
  world.answers[NOTES] = [note(2, "Nino had red shoes.")];
  await open();
  expect(await screen.findByText("Nino had red shoes.")).toBeTruthy();
  expect(screen.getByText(t.yours)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: t.change }));
  await write("  ");
  fireEvent.click(screen.getByRole("button", { name: t.save }));
  await waitFor(() => expect(del).toHaveBeenCalledWith("me/story-notes/2"));
  expect(put).not.toHaveBeenCalled();
});

test("with no connection it is kept here and says so; another account never sees it", async () => {
  put.mockRejectedValue(new TypeError("network"));
  await open();
  await write("Only here for now");
  fireEvent.click(screen.getByRole("button", { name: t.save }));
  expect(await screen.findByText("Only here for now")).toBeTruthy();
  expect(screen.getByText(t.waits)).toBeTruthy();
  cleanup();
  keepAccount({ account: "somebody-else", open: false });
  world.me = { ...world.me, id: "somebody-else" };
  await open();
  await field();
  expect(screen.queryByText("Only here for now")).toBeNull();
  expect(((await field()) as HTMLTextAreaElement).value).toBe("");
});

test("a server that has no notes yet takes nothing away", async () => {
  put.mockRejectedValue(
    new ApiRequestError(404, { code: "not_found", message: "" })
  );
  await open();
  await write("Kept until it can be sent");
  fireEvent.click(screen.getByRole("button", { name: t.save }));
  expect(await screen.findByText(t.waits)).toBeTruthy();
});

test("at the end of a session the question has the field, a step back and Today", async () => {
  const onBack = vi.fn();
  const onHome = vi.fn();
  function End() {
    const view = useStory();
    return view.kind === "story" ? (
      <StoryEnd
        walk={walkOf(view)}
        step="question"
        onNext={vi.fn()}
        onBack={onBack}
        onHome={onHome}
      />
    ) : null;
  }
  renderApp(<End />);
  expect(await field()).toBeTruthy();
  // with a field to write in, nobody is told there is nothing to write
  expect(screen.queryByText(en.story.page.thought)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: en.glass.back }));
  expect(onBack).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: en.glass.nav.home }));
  expect(onHome).toHaveBeenCalledOnce();
});
