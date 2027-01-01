/**
 * The valley's map under the hands: what moves is the part of the drawing in the window,
 * the page is never held, and everything has a button and a key.
 */
import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import { IntlEn } from "@/i18n/testing";
import { progressOf, storyFor } from "@/story";
import { MapHelp } from "./MapHelp";
import { ValleyMap } from "./ValleyMap";

const t = en.story.map;
const NOW = new Date(2026, 11, 24, 10);
const progress = progressOf(storyFor("frank", "en"), {
  finished: [new Date(2026, 11, 20)],
  now: NOW,
  games: [],
  played: [],
} as unknown as Parameters<typeof progressOf>[1]);

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () => new Response('<svg viewBox="0 0 390 780"><g id="hut"/></svg>')
    )
  );
  // the buttons jump instead of gliding, as for whoever asked for less motion
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduced-motion"),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  vi.stubGlobal("scrollBy", vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function open() {
  render(
    <IntlEn>
      <QueryClientProvider client={new QueryClient()}>
        <ValleyMap
          progress={progress}
          teller="frank"
          label="The map"
          caption="Today"
        />
      </QueryClientProvider>
    </IntlEn>
  );
  await vi.waitFor(() =>
    expect(document.querySelector(".g-map-land #hut")).toBeTruthy()
  );
  return screen.getByRole("img", { name: "The map" });
}
/** The part of the drawing in the window: x, y, width, height. */
const seen = () =>
  document
    .querySelector(".g-map-land")!
    .getAttribute("viewBox")!
    .split(" ")
    .map(Number);
const button = (name: string) => screen.getByRole("button", { name });
const wheel = (map: HTMLElement, init: WheelEventInit) => {
  const event = createEvent.wheel(map, init);
  act(() => void fireEvent(map, event));
  return event.defaultPrevented;
};

test("the buttons bring it nearer and farther, up to its ends, and back to who walks", async () => {
  await open();
  const [x, y, wide] = seen();
  expect(wide).toBeCloseTo(390);
  fireEvent.click(button(t.larger));
  expect(seen()[2]).toBeCloseTo(390 / 1.6);
  for (let i = 0; i < 4; i += 1) fireEvent.click(button(t.larger));
  expect(seen()[2]).toBeCloseTo(130);
  expect(button(t.larger).getAttribute("aria-disabled")).toBe("true");
  for (let i = 0; i < 6; i += 1) fireEvent.click(button(t.smaller));
  // all of the valley is in the window
  expect(seen()[3]).toBeGreaterThanOrEqual(780);
  expect(button(t.smaller).getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(button(t.here));
  expect(seen()[2]).toBeCloseTo(390);
  expect(seen()[0]).toBeCloseTo(x);
  expect(Math.abs(seen()[1] - y)).toBeLessThan(400);
});

test("the wheel scrolls the page; with Ctrl or Cmd, or a pinch, it brings the map nearer", async () => {
  const map = await open();
  const before = seen();
  expect(wheel(map, { deltaY: 100 })).toBe(false);
  expect(seen()).toEqual(before);
  expect(wheel(map, { deltaY: -40, ctrlKey: true })).toBe(true);
  expect(seen()[2]).toBeLessThan(before[2]);
  const nearer = seen()[2];
  expect(wheel(map, { deltaY: -40, metaKey: true })).toBe(true);
  expect(seen()[2]).toBeLessThan(nearer);
});

test("a finger moves it, and past its edge goes on to scroll the page", async () => {
  const map = await open();
  const at = (type: string, clientY: number, timeStamp: number) => {
    const event = new MouseEvent(type, { bubbles: true, clientY, clientX: 50 });
    Object.defineProperties(event, {
      pointerId: { value: 1 },
      pointerType: { value: "touch" },
      timeStamp: { value: timeStamp },
    });
    act(() => void map.dispatchEvent(event));
  };
  const [, y] = seen();
  at("pointerdown", 200, 0);
  at("pointermove", 190, 100);
  expect(seen()[1]).toBeGreaterThan(y);
  expect(window.scrollBy).not.toHaveBeenCalled();
  at("pointermove", -4000, 200);
  expect(window.scrollBy).toHaveBeenCalled();
  at("pointerup", -4000, 900);
});

test("two fingers opened bring it nearer", async () => {
  const map = await open();
  const at = (type: string, pointerId: number, clientX: number) => {
    const event = new MouseEvent(type, {
      bubbles: true,
      clientX,
      clientY: 200,
    });
    Object.defineProperties(event, {
      pointerId: { value: pointerId },
      pointerType: { value: "touch" },
    });
    act(() => void map.dispatchEvent(event));
  };
  at("pointerdown", 1, 100);
  at("pointerdown", 2, 200);
  at("pointermove", 2, 300);
  expect(seen()[2]).toBeCloseTo(195);
});

test("the keyboard moves it, and leaves the page its keys at the edge", async () => {
  const map = await open();
  expect(map.tabIndex).toBe(0);
  const key = (name: string) => fireEvent.keyDown(map, { key: name });
  // at the drawing's own width there is nowhere to go sideways
  expect(key("ArrowRight")).toBe(true);
  expect(key("+")).toBe(false);
  const [x] = seen();
  expect(key("ArrowRight")).toBe(false);
  expect(seen()[0]).toBeGreaterThan(x);
  expect(key("Home")).toBe(false);
  expect(key("Tab")).toBe(true);
});

test("the map explains itself the first time it is seen, and again when asked", () => {
  const help = (shown = true) => (
    <IntlEn>
      <MapHelp teller="frank" shown={shown} />
    </IntlEn>
  );
  // behind the notebook, on a phone, it waits
  render(help(false));
  expect(screen.queryByRole("dialog")).toBeNull();
  cleanup();
  render(help());
  expect(screen.getByRole("dialog")).toBeTruthy();
  fireEvent.click(button(t.understood));
  expect(screen.queryByRole("dialog")).toBeNull();
  cleanup();
  render(help());
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(button(t.what));
  expect(screen.getByText(t.help.roads)).toBeTruthy();
});
