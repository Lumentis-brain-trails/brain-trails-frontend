/**
 * Who is offered the trail to the flag, as this site asks it (`useHikeOffer`), and the
 * walk's shapes on either ground. The rules are the phone app's modules, copied; these
 * hold them on this site's own doors: the browser's storage, `GET /config`, `GET
 * /landscape`.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { benchIsland } from "@/bench/island";
import { benchLandscape } from "@/bench/landscape";
import { flatShapes } from "@/components/island/flat";
import { ApiRequestError } from "@/lib/api";
import {
  declinedToday,
  hikeConfig,
  hikeTarget,
  noticeRead,
  rememberDecline,
  rememberNotice,
} from "@/lib/hike/block";
import {
  groundOf,
  islandOfMap,
  modelFor,
  sameDrawing,
} from "@/lib/hike/ground";
import { trailOf } from "@/lib/hike/trail";
import { terrainOf } from "@/lib/island";
import type { ModelFrame } from "@/lib/islandPicture";
import { navigationField } from "@/lib/neurofeedback/navigation";
import { alongSteps } from "./HikeScene";
import {
  BESIDE_FLAG,
  WALK_STEPS,
  flagOnPicture,
  flatStage,
  modelStage,
  shareOf,
  trailShapes,
} from "./scene";
import { useHikeOffer } from "./useHikeOffer";

const world = vi.hoisted(() => ({
  features: {} as Record<string, boolean>,
  live_url: "https://live.example" as string | null,
  me: { id: "u1", is_client: false } as Record<string, unknown>,
  map: null as unknown,
  asked: [] as string[],
}));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: async (path: string) => {
      world.asked.push(path);
      if (path === "config")
        return { features: world.features, live_url: world.live_url };
      if (path === "auth/me") return world.me;
      if (path === "landscape") {
        if (world.map instanceof Error) throw world.map;
        return world.map;
      }
      return {};
    },
  },
}));

const map = benchLandscape();
const island = benchIsland();

beforeEach(() => {
  window.localStorage.clear();
  world.features = { neurofeedback: true, live: true };
  world.live_url = "https://live.example";
  world.me = { id: "u1", is_client: false };
  world.map = map;
  world.asked = [];
});
afterEach(() => vi.useRealTimers());

function offer(headband: boolean) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderHook(() => useHikeOffer(headband), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}
/** The answers have come, and the hook has had its turn. */
const settled = () => new Promise((done) => setTimeout(done, 30));

describe("who is offered the trail", () => {
  it("somebody who trains alone, with the headband on, the live service and a map with a place for the flag", async () => {
    const { result } = offer(true);
    await waitFor(() => expect(result.current).not.toBeNull());
    expect(result.current).toMatchObject({
      person: "u1",
      baseUrl: "https://live.example",
      target: { preset: "performance", epoch: map.epoch },
    });
  });

  it("nobody without the headband: the map is not even asked for", async () => {
    const { result } = offer(false);
    await settled();
    expect(result.current).toBeNull();
    expect(world.asked).not.toContain("landscape");
  });

  it.each([
    ["neurofeedback off", () => (world.features = { live: true })],
    ["the live service off", () => (world.features = { neurofeedback: true })],
    ["no address for its sockets", () => (world.live_url = null)],
  ])("nobody with %s, and nothing is asked", async (_what, change) => {
    change();
    const { result } = offer(true);
    await settled();
    expect(result.current).toBeNull();
    expect(world.asked).not.toContain("landscape");
  });

  it("never a clinic's patient: the environment's flags do not say what their clinic may", async () => {
    world.me = { id: "u2", is_client: true };
    const { result } = offer(true);
    await settled();
    expect(result.current).toBeNull();
    expect(world.asked).not.toContain("landscape");
  });

  it("nobody whose map is refused, or holds no place for the flag", async () => {
    world.map = new ApiRequestError(409, { code: "no_landscape", message: "" });
    const refused = offer(true);
    await settled();
    expect(refused.result.current).toBeNull();
    world.map = { ...map, presets: {} };
    const bare = offer(true);
    await settled();
    expect(bare.result.current).toBeNull();
  });

  it('nobody who said "Not today" today, in this browser; tomorrow they are asked again', async () => {
    rememberDecline("u1");
    expect(declinedToday("u1")).toBe(true);
    expect(declinedToday("u1", new Date(Date.now() + 86_400_000))).toBe(false);
    // somebody else on this browser is still asked
    expect(declinedToday("u9")).toBe(false);
    const { result } = offer(true);
    await settled();
    expect(result.current).toBeNull();
  });

  it("keeps what it remembers under the site's own names", () => {
    rememberDecline("u1");
    rememberNotice("u1");
    expect(noticeRead("u1")).toBe(true);
    expect(Object.keys(window.localStorage).sort()).toEqual([
      "bt-hike:not-today:u1",
      "bt-hike:notice:u1",
    ]);
  });
});

describe("the flag and the block", () => {
  it("stand on where the person does best in the games, else where they were most focused", () => {
    expect(hikeTarget(map)?.preset).toBe("performance");
    expect(hikeTarget(benchLandscape(false))?.preset).toBe("focus");
    expect(hikeTarget({ ...map, presets: {} })).toBeNull();
  });

  it("are the landscape block of the older pictures, with the navigation reward", () => {
    const config = hikeConfig(hikeTarget(map)!);
    expect(config).toMatchObject({
      signal: "landscape_region",
      feedback: "map",
      baseline_s: 60,
      duration_s: 180,
      targets: { reward: "navigation", epoch: map.epoch },
    });
  });
});

describe("the ground", () => {
  it("is the person's island when it is the map's own drawing, else the map's own ground", () => {
    expect(sameDrawing(island, map)).toBe(true);
    expect(groundOf(map, island)).toBe(island);
    const other = { ...island, epoch: island.epoch + 1 };
    expect(groundOf(map, other).places).toEqual([]);
    expect(groundOf(map, null)).toEqual(islandOfMap(map));
  });

  it("is the model's picture only when the picture is of that very drawing", () => {
    const picture = {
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
      source: { uri: "https://files.example/island.webp" },
      epoch: map.epoch,
    };
    expect(modelFor(map, island, picture)).toBe(picture);
    expect(
      modelFor(map, island, { ...picture, epoch: map.epoch + 1 })
    ).toBeNull();
    expect(modelFor(map, null, picture)).toBeNull();
    expect(modelFor(map, island, null)).toBeNull();
  });
});

describe("the trail as shapes", () => {
  const FRAME: ModelFrame = {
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
  };
  const terrain = terrainOf(island);
  const target = hikeTarget(map)!;
  const nav = navigationField(map, target.points, 4, 0.08)!;
  // a start well away from the flag, on the map
  const [x0, x1, y0, y1] = map.bounds;
  const start = { x: x0 + 0.3 * (x1 - x0), y: y0 + 0.55 * (y1 - y0) };
  const trail = trailOf(nav, { ...start, time: 1, missing: null } as never);

  it("has a line to walk from that start", () => {
    expect(trail).not.toBeNull();
    expect(trail!.points.length).toBeGreaterThan(5);
  });

  it.each([
    ["the model's picture", () => modelStage(terrain, FRAME)],
    ["the flat island", () => flatStage(terrain, flatShapes(terrain))],
  ])(
    "on %s: dots along the way, the flag in the picture, the walker beside it at the end",
    (_name, make) => {
      const stage = make();
      const shapes = trailShapes(stage, trail!);
      expect(shapes.count).toBeGreaterThan(2);
      expect(shapes.steps).toHaveLength(WALK_STEPS + 1);
      const flag = shareOf(stage, shapes.flag);
      for (const share of [flag.left, flag.top]) {
        expect(share).toBeGreaterThan(0);
        expect(share).toBeLessThan(1);
      }
      expect(shapes.flag).toEqual(stage.at(trail!.flag.x, trail!.flag.y));
      // the walker stops beside the flag, not on it
      const last = shapes.steps[WALK_STEPS];
      expect(
        Math.hypot(last.x - shapes.flag.x, last.y - shapes.flag.y)
      ).toBeGreaterThanOrEqual(BESIDE_FLAG * 0.5);
      // before the trail is set the flag is on the map's first place
      const first = flagOnPicture(stage, target.points[0]);
      expect(Number.isFinite(first.x) && Number.isFinite(first.y)).toBe(true);
    }
  );

  it("puts the walker between two places of the way, never beyond its ends", () => {
    const steps = [
      { left: 0, top: 0 },
      { left: 0.5, top: 0.2 },
      { left: 1, top: 0.4 },
    ];
    expect(alongSteps(steps, 0)).toEqual({ left: 0, top: 0 });
    expect(alongSteps(steps, 0.25)).toEqual({ left: 0.25, top: 0.1 });
    expect(alongSteps(steps, 1)).toEqual({ left: 1, top: 0.4 });
    expect(alongSteps(steps, 7)).toEqual({ left: 1, top: 0.4 });
    expect(alongSteps(steps, -1)).toEqual({ left: 0, top: 0 });
  });
});
