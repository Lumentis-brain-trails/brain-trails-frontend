import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GlassRoot } from "@/components/glass";
import { IntlEn } from "@/i18n/testing";
import { api, ApiRequestError } from "@/lib/api";
import { type Island, seenOf } from "@/lib/island";
import { makePerson } from "@/lib/landscape.fixture";
import { IslandScreen } from "./IslandScreen";
import { leadsTo } from "@/test/leads";

// jsdom has no WebGL: what a browser without it does is what is seen here
const scene = vi.hoisted(() => ({ make: vi.fn() }));
const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
}));
vi.mock("./scene", () => ({ createIslandView: scene.make }));

const { island } = makePerson({ sessions: 12, n: 60 });
let answer: () => Promise<Island>;

function show(node = <IslandScreen person="p1" back="/account" />) {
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
      <IslandScreen person="p1" back="/account" />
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
  leadsTo(push, "Go back", "/account");
});

test("out of reach: it can be tried again", async () => {
  answer = refuse(400, "odd");
  show();
  const again = await screen.findByRole("button", { name: "Try again" });
  answer = () => Promise.resolve(island);
  fireEvent.click(again);
  expect(await screen.findByText("Your places")).toBeInTheDocument();
});

/** The island with the backend's render of this drawing: a 1400 x 1050 frame, cut. */
const rendered = (over: Record<string, unknown> = {}): Island => ({
  ...island,
  picture: {
    url: "https://files.example/island.webp?signature=1",
    width: 1400,
    height: 1050,
    crop: [67, 168, 1306, 961],
    camera: {
      ortho_scale: 8.9,
      elevation_deg: 40,
      target_z: 0.35,
      across: 0.6,
      up: 0.6,
    },
    epoch: island.epoch,
    version: island.version,
    ...over,
  },
});

test("with a picture of its 3D model the island is that picture, and the flag stands on it", async () => {
  answer = () => Promise.resolve(rendered());
  show();
  const picture = await screen.findByTestId("island-model");
  expect(picture.getAttribute("src")).toBe(
    "https://files.example/island.webp?signature=1"
  );
  // the picture says its places aloud, and nothing turns
  expect(
    screen.getByRole("img", { name: /seen from the air, with the meadow/ })
  ).toContainElement(picture);
  expect(screen.queryByRole("button", { name: "Turn left" })).toBeNull();
  expect(scene.make).not.toHaveBeenCalled();
  const lake = await screen.findByRole("button", { name: /The lake/ });
  fireEvent.click(lake);
  const flag = await screen.findByTestId("flag");
  // somewhere on the picture, by the camera's numbers
  for (const side of ["left", "top"] as const) {
    const share = parseFloat(flag.style[side]);
    expect(share).toBeGreaterThan(0);
    expect(share).toBeLessThan(100);
  }
  fireEvent.click(lake);
  expect(screen.queryByTestId("flag")).toBeNull();
});

test("a picture of another drawing of the map, or one that does not come, leaves the drawn island", async () => {
  answer = () => Promise.resolve(rendered({ epoch: island.epoch + 1 }));
  show();
  await screen.findByRole("button", { name: /The lake/ });
  expect(screen.queryByTestId("island-model")).toBeNull();
  cleanup();
  answer = () => Promise.resolve(rendered());
  show();
  fireEvent.error(await screen.findByTestId("island-model"));
  await vi.waitFor(() =>
    expect(screen.queryByTestId("island-model")).toBeNull()
  );
  // here, with no WebGL, that is the flat one
  await vi.waitFor(() =>
    expect(screen.getByRole("img", { name: /seen from the air/ }).tagName).toBe(
      "svg"
    )
  );
});
