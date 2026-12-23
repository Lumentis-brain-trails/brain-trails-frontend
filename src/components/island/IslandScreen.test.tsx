import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GlassRoot } from "@/components/glass";
import { IntlEn } from "@/i18n/testing";
import { api, ApiRequestError } from "@/lib/api";
import { type Island, seenOf } from "@/lib/island";
import { makePerson } from "@/lib/landscape.fixture";
import { IslandPage, PatientIslandPage } from "./IslandPage";
import { IslandScreen } from "./IslandScreen";

const workspace = vi.hoisted(() => ({
  features: { island: true } as Record<string, boolean> | undefined,
  failed: false,
  replace: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: workspace.replace }),
}));
vi.mock("@/lib/workspace", () => ({
  useCurrentWorkspace: () => ({ id: "w1" }),
  useWorkspaceConfig: () => ({
    data: workspace.features && { features: workspace.features },
    isError: workspace.failed,
  }),
}));
// jsdom has no WebGL: what a browser without it does is what is seen here
const scene = vi.hoisted(() => ({ make: vi.fn() }));
vi.mock("./scene", () => ({ createIslandView: scene.make }));

const { island } = makePerson({ sessions: 12, n: 60 });
let answer: () => Promise<Island>;

function show(node = <IslandScreen person="p1" home="/today" />) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <IntlEn>
        <GlassRoot>{node}</GlassRoot>
      </IntlEn>
    </QueryClientProvider>
  );
}
const refuse = (status: number, code: string) => () =>
  Promise.reject(new ApiRequestError(status, { code, message: code }));

beforeEach(() => {
  localStorage.clear();
  workspace.features = { island: true };
  workspace.failed = false;
  workspace.replace.mockReset();
  scene.make.mockReset().mockImplementation(() => {
    throw new Error("no WebGL");
  });
  answer = () => Promise.resolve(island);
  vi.spyOn(api, "get").mockImplementation((() => answer()) as never);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("without WebGL the island is flat, and says its places in words", async () => {
  show();
  const picture = await screen.findByRole("img", {
    name: "Your island seen from the air, with the meadow, the wood, the mountain, the lake.",
  });
  await vi.waitFor(() => expect(picture.isConnected).toBe(false));
  expect(screen.getByRole("img", { name: /seen from the air/ }).tagName).toBe(
    "svg"
  );
  // what does not turn has no button to turn it
  expect(screen.queryByRole("button", { name: "Turn left" })).toBeNull();
  expect(api.get).toHaveBeenCalledWith("landscape/island");
});

test("a place in the list puts the flag on it, and takes it away", async () => {
  show();
  const lake = await screen.findByRole("button", { name: /The lake/ });
  await screen.findByRole("img", { name: /seen from the air/ });
  fireEvent.click(lake);
  expect(lake).toHaveAttribute("aria-pressed", "true");
  expect(lake).toHaveTextContent("The flag is there");
  expect(await screen.findByTestId("flag")).toBeInTheDocument();
  fireEvent.click(lake);
  expect(screen.queryByTestId("flag")).toBeNull();
});

test("with WebGL it turns by the buttons and by drag, and is let go at the end", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  const view = {
    turn: vi.fn(),
    drag: vi.fn(),
    show: vi.fn(),
    resize: vi.fn(),
    pause: vi.fn(),
    dispose: vi.fn(),
  };
  scene.make.mockReset().mockReturnValue(view);
  const { unmount } = show(
    <GlassRoot motion="off">
      <IslandScreen person="p1" home="/today" />
    </GlassRoot>
  );
  await vi.waitFor(() => expect(scene.make).toHaveBeenCalled());
  expect(scene.make.mock.calls[0][1]).toMatchObject({ moving: false });
  fireEvent.click(await screen.findByRole("button", { name: "Turn right" }));
  expect(view.turn).toHaveBeenCalledWith(Math.PI / 4);
  const canvas = screen.getByRole("img", { name: /seen from the air/ });
  fireEvent.pointerMove(canvas, { clientX: 5 });
  expect(view.drag).not.toHaveBeenCalled();
  fireEvent.pointerDown(canvas, { clientX: 100 });
  fireEvent.pointerMove(canvas, { clientX: 60 });
  fireEvent.pointerUp(canvas);
  expect(view.drag).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: /The wood/ }));
  expect(view.show).toHaveBeenLastCalledWith(
    expect.objectContaining({ x: expect.any(Number) })
  );
  unmount();
  expect(view.dispose).toHaveBeenCalled();
  vi.unstubAllGlobals();
});

test("a new place is said once, and tagged; the next visit it is known", async () => {
  const before = seenOf(island);
  delete before.places.lake;
  localStorage.setItem("bt:island:seen:p1", JSON.stringify(before));
  const { unmount } = show();
  expect(
    await screen.findByText("Since your last visit there is a lake.")
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /New.*The lake/ })).toBeVisible();
  unmount();
  show();
  expect(
    await screen.findByText(/The island is as you left it/)
  ).toBeInTheDocument();
  expect(screen.queryByText("New")).toBeNull();
});

test("while the last session is being drawn the island is still there", async () => {
  answer = () => Promise.resolve({ ...island, pending: true });
  show();
  expect(
    await screen.findByText(/latest session is being drawn/)
  ).toBeInTheDocument();
  expect(screen.getByText("Your places")).toBeInTheDocument();
});

test("only mist: no list, and the picture says so", async () => {
  answer = () => Promise.resolve({ ...island, places: [], mixed: [], mist: 1 });
  show();
  await vi.waitFor(() =>
    expect(screen.getByRole("img", { name: /under the mist/ }).tagName).toBe(
      "svg"
    )
  );
  expect(screen.queryByText("Your places")).toBeNull();
});

test.each([
  [409, "not_ready", /comes up after the first sessions/],
  [403, "not_shared", /is with your carer for now/],
  [403, "tier_required", /part of the Premium plan/],
  [404, "not_found", /There is no island here/],
])("%i %s: a sentence and a way on", async (status, code, words) => {
  answer = refuse(status, code);
  show();
  expect(await screen.findByText(words)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Go back" })).toHaveAttribute(
    "href",
    "/today"
  );
});

test("out of reach: it can be tried again", async () => {
  answer = refuse(400, "odd");
  show();
  const again = await screen.findByRole("button", { name: "Try again" });
  answer = () => Promise.resolve(island);
  fireEvent.click(again);
  expect(await screen.findByText("Your places")).toBeInTheDocument();
});

test("the page is there only with the flag, and leads home without it", async () => {
  workspace.features = { island: false };
  const { container, unmount } = show(<IslandPage home="/my" />);
  expect(container).not.toHaveTextContent(/\w/);
  expect(workspace.replace).toHaveBeenCalledWith("/my");
  expect(api.get).not.toHaveBeenCalled();
  unmount();
  workspace.features = { island: true };
  show(<IslandPage home="/my" />);
  expect(await screen.findByText("Your places")).toBeInTheDocument();
});

test("a patient with no workspace of their own: the API says whether it is there", async () => {
  workspace.features = undefined;
  const asked = vi
    .spyOn(api, "get")
    .mockImplementation(((path: string) =>
      path === "auth/me" ? Promise.resolve({ id: "u1" }) : answer()) as never);
  const { unmount } = show(<PatientIslandPage home="/my" />);
  expect(await screen.findByText("Your places")).toBeInTheDocument();
  expect(localStorage.getItem("bt:island:seen:u1")).not.toBeNull();
  expect(asked).toHaveBeenCalledWith("landscape/island");
  unmount();

  answer = refuse(404, "not_found");
  const { container } = show(<PatientIslandPage home="/my" />);
  await vi.waitFor(() => expect(workspace.replace).toHaveBeenCalledWith("/my"));
  expect(container).not.toHaveTextContent(/\w/);
});
