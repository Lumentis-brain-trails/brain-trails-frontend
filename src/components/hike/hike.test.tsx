/**
 * The trail to the flag on the phone app's test world (`src/bench`, copied): an invented
 * map and island, and a live room in memory that answers each second of signal with a
 * window of a made-up walk. Nothing here reaches a network, and nothing here shows that
 * the walk moves with a real person's state.
 */
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import { benchIsland } from "@/bench/island";
import { benchLandscape } from "@/bench/landscape";
import { LiveRooms } from "@/bench/liveRoom";
import { ApiRequestError } from "@/lib/api";
import { HIKE_SECONDS, hikeTarget } from "@/lib/hike/block";
import type { Island } from "@/lib/island";
import { liveSocketIs } from "@/lib/live/wire";
import type { BandPacket } from "@/lib/muse/band";
import type { MarkerDraft } from "@/lib/protocol/marker";
import { renderApp } from "@/test/person";
import { HikeMoment } from "./HikeMoment";

const rooms = vi.hoisted(() => ({ now: null as unknown as LiveRooms }));
const island = vi.hoisted(() => ({
  answer: null as unknown as () => Promise<Island>,
}));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: async (path: string) => {
      if (path === "landscape/island") return island.answer();
      if (path === "config") return { features: {} };
      return {};
    },
    // the two ticket doors of the live service, answered by the room in memory
    post: async (path: string) => {
      const found = /^sessions\/(.+)\/live\/(producer|observer)-ticket$/.exec(
        path
      );
      if (!found) throw new Error(`not expected here: ${path}`);
      return rooms.now.issue(found[1], found[2] as "producer" | "observer");
    },
  },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/today/session",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

const t = en.hike;
const map = benchLandscape();
const target = hikeTarget(map)!;
const full = { ...HIKE_SECONDS };
const CHANNELS = ["TP9", "AF7", "AF8", "TP10"] as const;

/** A headband's signal, quiet and steady: sixteen samples of each point every 62.5 ms. */
function headband() {
  const listeners = new Set<(packet: BandPacket) => void>();
  let index = 0;
  const timer = setInterval(() => {
    for (const channel of CHANNELS) {
      const samples = Float32Array.from({ length: 16 }, (_, k) => {
        const s = (index + k) / 256;
        return (
          6 * Math.sin(2 * Math.PI * 10 * s) + 2 * Math.sin(2 * Math.PI * 3 * s)
        );
      });
      for (const listener of [...listeners])
        listener({
          channel,
          sampleIndex: index,
          samples,
          hostMs: performance.now(),
        });
    }
    index += 16;
  }, 62.5);
  return {
    signal: (listener: (packet: BandPacket) => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    off: () => clearInterval(timer),
  };
}

let band = {
  signal: (() => () => {}) as ReturnType<typeof headband>["signal"],
  off: () => {},
};
let emitted: MarkerDraft[] = [];
const onDone = vi.fn();
const labels = () => emitted.map((draft) => draft.label);
const metaOf = (label: string) =>
  emitted.find((draft) => draft.label === label)?.meta ?? {};

/** Time goes by a second at a time, so that what a second caused is heard in the next. */
async function seconds(n: number) {
  for (let k = 0; k < n; k += 1)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
}
const press = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
    await vi.advanceTimersByTimeAsync(50);
  });
};
const walker = () =>
  Number(screen.getByTestId("hike-walker").getAttribute("data-place"));

function show() {
  return renderApp(
    <HikeMoment
      person="u1"
      who="laura"
      sessionId="s1"
      baseUrl="https://live.example"
      map={map}
      target={target}
      signal={band.signal}
      connected
      emit={(draft) => emitted.push(draft)}
      onDone={onDone}
    />
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  HIKE_SECONDS.baseline = 20;
  HIKE_SECONDS.walk = 60;
  rooms.now = new LiveRooms();
  rooms.now.script.baseline = 22;
  rooms.now.script.pace = 3;
  liveSocketIs(rooms.now.Socket);
  island.answer = async () => benchIsland();
  band = headband();
  emitted = [];
  onDone.mockClear();
});
afterEach(() => {
  cleanup();
  band.off();
  liveSocketIs(null);
  vi.useRealTimers();
});
afterAll(() => Object.assign(HIKE_SECONDS, full));

/** From the offer to the stage, the notice read on the way. */
async function toTheStage() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(50);
  });
  expect(screen.getByText(t.offer.title)).toBeTruthy();
  await press(t.offer.yes);
  expect(screen.getByText(t.notice.title)).toBeTruthy();
  await press(t.notice.agree);
  expect(screen.getByText(t.ready.title)).toBeTruthy();
}

test("offered, accepted, walked to its end: the companion walks the day's trail on the person's island", async () => {
  show();
  await toTheStage();
  // the island and the flag are there; the trail does not exist yet
  expect(screen.getByRole("img", { name: t.picture.ready })).toBeTruthy();
  expect(screen.getByTestId("hike-ground-flat")).toBeTruthy();
  expect(screen.getByTestId("island-flag")).toBeTruthy();
  expect(screen.queryByTestId("hike-walker")).toBeNull();
  await seconds(HIKE_SECONDS.baseline + 8);
  // the start is fixed: the trail is drawn once, and Laura stands at its start
  expect(screen.getByText(t.walk.title)).toBeTruthy();
  expect(screen.getByText(t.walk.text.replace("{name}", "Laura"))).toBeTruthy();
  expect(screen.getByTestId("hike-trail")).toBeTruthy();
  const early = walker();
  await seconds(18);
  // the made-up walk goes towards the flag, and so does she: never in one jump
  const later = walker();
  expect(later).toBeGreaterThan(early);
  expect(later).toBeLessThanOrEqual(1);
  // no number is shown about the person
  expect(document.body.textContent).not.toMatch(/\d+\s?%/);
  await seconds(HIKE_SECONDS.walk);
  expect(screen.getByText(t.end.duration.title)).toBeTruthy();
  await press(t.end.continue);
  expect(onDone).toHaveBeenCalledWith("duration");

  // what the session's timeline was told, between its steps
  expect(labels().slice(0, 3)).toEqual([
    "hike_offered",
    "hike_accepted",
    "block_start",
  ]);
  expect(metaOf("block_start")).toMatchObject({
    block_id: "trail-1",
    kind: "moment",
    condition: "trail",
  });
  expect(metaOf("nf_start")).toMatchObject({
    signal: "landscape_region",
    feedback: "trail",
    ground: "flat",
    preset: "performance",
    reward: "navigation",
    baseline_s: 20,
    duration_s: 60,
  });
  expect(metaOf("nf_trail")).toMatchObject({ drawn: true });
  const walked = emitted.filter(
    (draft) =>
      draft.label === "nf_update" &&
      typeof draft.meta?.neural_hike_progress === "number"
  );
  expect(walked.length).toBeGreaterThan(20);
  expect(metaOf("block_end")).toMatchObject({ ended: "duration" });
  expect(labels()).not.toContain("hike_declined");
}, 30_000);

test('"Not today" is one press, remembered until midnight, and nothing of the block is written', async () => {
  show();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(50);
  });
  await press(t.offer.no);
  expect(onDone).toHaveBeenCalledWith("declined");
  expect(labels()).toEqual(["hike_offered", "hike_declined"]);
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  expect(window.localStorage.getItem("bt-hike:not-today:u1")).toBe(
    `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
  );
});

test("the notice is read once: the second time the offer leads straight to the stage", async () => {
  window.localStorage.setItem("bt-hike:notice:u1", "1");
  show();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(50);
  });
  await press(t.offer.yes);
  expect(screen.queryByText(t.notice.title)).toBeNull();
  expect(screen.getByText(t.ready.title)).toBeTruthy();
});

test("with a picture of the island's 3D model the trail is drawn on it, once it is on screen", async () => {
  const drawn = benchIsland();
  island.answer = async () => ({
    ...drawn,
    picture: {
      url: "https://files.example/island.webp",
      width: 1400,
      height: 1050,
      crop: [67, 168, 1306, 961],
      camera: {
        ortho_scale: 8.9,
        elevation_deg: 40,
        target_z: 0.12,
        across: 0.75,
        up: 0.7875,
      },
      epoch: drawn.epoch,
      version: drawn.version,
    },
  });
  show();
  await toTheStage();
  const picture = screen.getByTestId("hike-ground-model");
  expect(picture.getAttribute("src")).toBe("https://files.example/island.webp");
  // nothing is drawn on the picture, and the block does not start, before it shows
  expect(screen.queryByTestId("hike-marks")).toBeNull();
  expect(labels()).not.toContain("block_start");
  await act(async () => {
    fireEvent.load(picture);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  expect(screen.getByTestId("hike-marks")).toBeTruthy();
  expect(metaOf("nf_start")).toMatchObject({ ground: "model" });
  await seconds(HIKE_SECONDS.baseline + 8);
  expect(screen.getByTestId("hike-walker-shadow")).toBeTruthy();
});

test("a picture that does not come leaves the flat island, and the record says so", async () => {
  const drawn = benchIsland();
  island.answer = async () => ({
    ...drawn,
    picture: {
      url: "https://files.example/gone.webp",
      width: 1400,
      height: 1050,
      crop: [67, 168, 1306, 961],
      camera: {
        ortho_scale: 8.9,
        elevation_deg: 40,
        target_z: 0.12,
        across: 0.75,
        up: 0.7875,
      },
      epoch: drawn.epoch,
      version: drawn.version,
    },
  });
  show();
  await toTheStage();
  await act(async () => {
    fireEvent.error(screen.getByTestId("hike-ground-model"));
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  expect(screen.getByTestId("hike-ground-flat")).toBeTruthy();
  expect(metaOf("nf_start")).toMatchObject({ ground: "flat" });
});

test("with no island to ask for, the trail is drawn on the map's own ground", async () => {
  island.answer = async () => {
    throw new ApiRequestError(409, { code: "no_landscape", message: "none" });
  };
  show();
  await toTheStage();
  expect(screen.getByTestId("hike-ground-flat")).toBeTruthy();
  expect(screen.getByTestId("island-flag")).toBeTruthy();
});

test('a pause holds the walk, and "That is enough for today" keeps what was walked', async () => {
  show();
  await toTheStage();
  await seconds(HIKE_SECONDS.baseline + 12);
  await press(en.kinds.exercise.pause);
  expect(
    screen.getByRole("dialog", { name: en.kinds.exercise.paused })
  ).toBeTruthy();
  const held = walker();
  await seconds(10);
  expect(walker()).toBe(held);
  await press(en.training.session.stop);
  expect(screen.getByText(en.training.session.enoughTitle)).toBeTruthy();
  expect(metaOf("block_end")).toMatchObject({
    ended: "stopped",
    ended_by: "user",
  });
  expect(labels()).toContain("nf_paused");
}, 30_000);

test("a headband that comes off ends the walk kindly", async () => {
  const worn: { set: (on: boolean) => void } = { set: () => undefined };
  function Session() {
    const [connected, setConnected] = useState(true);
    worn.set = setConnected;
    return (
      <HikeMoment
        person="u1"
        who="laura"
        sessionId="s1"
        baseUrl="https://live.example"
        map={map}
        target={target}
        signal={band.signal}
        connected={connected}
        emit={(draft) => emitted.push(draft)}
        onDone={onDone}
      />
    );
  }
  renderApp(<Session />);
  await toTheStage();
  await seconds(HIKE_SECONDS.baseline + 10);
  await act(async () => {
    worn.set(false);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
  expect(screen.getByText(t.end.headband_lost.title)).toBeTruthy();
  expect(metaOf("block_end")).toMatchObject({ ended: "headband_lost" });
}, 30_000);
