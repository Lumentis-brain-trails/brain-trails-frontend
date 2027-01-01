// Copied from brain-trails-app/src/lib/live/position.test.ts by `npm run twins`: the app is the source.
// Never edited here.
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ApiRequestError } from "@/lib/api";
import type { LandscapePoint } from "@/lib/neurofeedback/landscape";

import { FakeSocket } from "./fakeSocket";
import { PositionRoom } from "./position";

const Impl = FakeSocket as unknown as typeof WebSocket;
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => FakeSocket.reset());

/** A room joined as its observer, with a clock in the test's hands. */
async function joined(
  options: { tickets?: () => Promise<{ ticket: string; ws_path: string }> } = {}
) {
  const clock = { now: 100_000 };
  const heard: LandscapePoint[] = [];
  const states: string[] = [];
  const room = new PositionRoom({
    sessionId: "s1",
    baseUrl: "https://api.example.test",
    now: () => clock.now,
    ticket:
      options.tickets ?? (async () => ({ ticket: "t", ws_path: "/live/sessions/s1" })),
    onState: (state) => states.push(state),
    WebSocketImpl: Impl,
  });
  room.subscribe((point) => heard.push(point));
  room.start();
  await flush();
  const socket = FakeSocket.last();
  socket.open();
  socket.receive({
    type: "hello",
    v: 2,
    role: "observer",
    landscape: true,
    analysed: true,
  });
  return { room, socket, heard, states, clock };
}

describe("the phone as its own room's observer", () => {
  test("it joins with its ticket at the live service's own address", async () => {
    const { socket, states } = await joined();
    expect(socket.url).toBe("wss://api.example.test/live/sessions/s1");
    expect(socket.sent[0]).toEqual({ ticket: "t", since: {} });
    expect(states.at(-1)).toBe("open");
  });

  test("each window on the map is told once, in order, with when it arrived", async () => {
    const { socket, heard, clock } = await joined();
    socket.receive({ id: "1-0", type: "place", i: 0, mx: 0.1, my: -0.5, lag_ms: 180 });
    clock.now += 1000;
    socket.receive({ id: "2-0", type: "place", i: 1, mx: 0.2, my: -0.4, lag_ms: 200 });
    expect(heard).toEqual([
      {
        i: 0,
        x: 0.1,
        y: -0.5,
        hostMs: 100_000,
        arrivalMs: 100_000,
        lagMs: 180,
        ownMap: true,
        epoch: null,
      },
      {
        i: 1,
        x: 0.2,
        y: -0.4,
        hostMs: 101_000,
        arrivalMs: 101_000,
        lagMs: 200,
        ownMap: true,
        epoch: null,
      },
    ]);
    // the same window again is not told again
    socket.receive({ id: "2-0", type: "place", i: 1, mx: 0.2, my: -0.4 });
    expect(heard).toHaveLength(2);
  });

  test("a hole is waited for; what comes with it is a burst, a second apart before the newest", async () => {
    const { socket, heard, clock } = await joined();
    socket.receive({ type: "place", i: 0, mx: 0, my: 0 });
    socket.receive({ type: "place", i: 2, mx: 2, my: 0 });
    socket.receive({ type: "place", i: 3, mx: 3, my: 0 });
    expect(heard.map((p) => p.i)).toEqual([0]);
    clock.now += 5000;
    socket.receive({ type: "place", i: 1, mx: 1, my: 0 });
    expect(heard.map((p) => p.i)).toEqual([0, 1, 2, 3]);
    expect(heard.slice(1).map((p) => p.hostMs)).toEqual([103_000, 104_000, 105_000]);
    expect(heard.slice(1).every((p) => p.arrivalMs === 105_000)).toBe(true);
  });

  test("the grown map says which drawing the windows are on: the epoch every later point carries", async () => {
    const { socket, heard } = await joined();
    socket.receive({ type: "place", i: 0, mx: 0, my: 0 });
    socket.receive({
      type: "landscape",
      live: true,
      bounds: [-1, 1, -1, 1],
      grid: {
        nx: 2,
        ny: 2,
        z: [
          [0, 1],
          [1, 0],
        ],
      },
      epoch: 7,
      trail: { t: [0, 1], x: [0, 0.5], y: [0, 0.5] },
    });
    // the frame re-sends every window on the grown map: only the new one is told
    expect(heard.map((p) => [p.i, p.epoch])).toEqual([
      [0, null],
      [1, 7],
    ]);
    socket.receive({ type: "place", i: 2, mx: 0.6, my: 0.6 });
    expect(heard.at(-1)).toMatchObject({ i: 2, epoch: 7 });
  });

  test("a map that is not the person's own is said on every point", async () => {
    const clock = { now: 0 };
    const heard: LandscapePoint[] = [];
    const room = new PositionRoom({
      sessionId: "s1",
      baseUrl: "https://api.example.test",
      now: () => clock.now,
      ticket: async () => ({ ticket: "t", ws_path: "/p" }),
      WebSocketImpl: Impl,
    });
    room.subscribe((point) => heard.push(point));
    room.start();
    await flush();
    const socket = FakeSocket.last();
    socket.open();
    socket.receive({ type: "hello", landscape: false });
    socket.receive({ type: "place", i: 0, mx: 0, my: 0 });
    expect(heard[0].ownMap).toBe(false);
    // the producer joined later, with the person's map
    socket.receive({ type: "room", producer: "on", landscape: true });
    socket.receive({ type: "place", i: 1, mx: 0, my: 0 });
    expect(heard[1].ownMap).toBe(true);
  });

  test("asked to come back after fifteen minutes (4408), it does, from where it last heard", async () => {
    const tickets = vi.fn(async () => ({ ticket: "t", ws_path: "/p" }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { socket, heard } = await joined({ tickets });
      socket.receive({ id: "1700-3", type: "place", i: 0, mx: 0, my: 0 });
      socket.drop(4408);
      await vi.advanceTimersByTimeAsync(1000);
      expect(tickets).toHaveBeenCalledTimes(2);
      const again = FakeSocket.last();
      expect(again).not.toBe(socket);
      again.open();
      expect(again.sent[0]).toEqual({ ticket: "t", since: { windows: "1700-3" } });
      again.receive({ type: "hello", landscape: true });
      again.receive({ id: "1701-0", type: "place", i: 1, mx: 1, my: 0 });
      expect(heard.map((p) => p.i)).toEqual([0, 1]);
    } finally {
      vi.useRealTimers();
    }
  });

  test("a session that finished (4409) is not asked for again, nor is a ticket that was refused", async () => {
    const tickets = vi.fn(async () => ({ ticket: "t", ws_path: "/p" }));
    const { socket, states } = await joined({ tickets });
    socket.drop(4409);
    await flush();
    expect(states.at(-1)).toBe("closed");
    expect(tickets).toHaveBeenCalledTimes(1);

    FakeSocket.reset();
    const refused = vi.fn(async () => {
      throw new ApiRequestError(404, { code: "not_found", message: "live is off" });
    });
    const off = new PositionRoom({
      sessionId: "s2",
      baseUrl: "https://api.example.test",
      ticket: refused,
      WebSocketImpl: Impl,
    });
    off.start();
    await flush();
    expect(FakeSocket.all).toHaveLength(0);
    expect(refused).toHaveBeenCalledTimes(1);
  });

  test("let go, it tells nothing more", async () => {
    const { room, socket, heard } = await joined();
    room.close();
    socket.receive({ type: "place", i: 0, mx: 0, my: 0 });
    expect(heard).toEqual([]);
    expect(socket.readyState).toBe(3);
  });
});
