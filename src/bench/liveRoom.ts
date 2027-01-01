// Copied from brain-trails-app/src/bench/liveRoom.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * The live service of the test world: rooms in memory, and a socket to them that
 * reaches no network.
 *
 * It speaks the live protocol (backend `docs/api/live-protocol.md`, version 2) as far
 * as a phone walking its trail needs: a ticket opens one socket, once; the producer's
 * chunks are counted by their `seq` and their samples; an observed room is "analysed",
 * which here means that each second of signal is answered with a `place` frame, a
 * window on the invented person's map; every thirty windows a `landscape` frame says
 * which drawing of the map they are on; `end` closes the trail.
 *
 * Where the windows fall is a walk made up for the purpose (`walkAt`): a minute
 * around where the person starts, then a noisy drift towards the place the bench's map
 * calls their best in the games, with a stretch that wanders off and comes back, so
 * that the progress along the trail rises, falls below where it was, and rises again.
 * It is not a model of anybody, and nothing here reads the signal it is sent: the
 * chunks only keep time. A bench build and tests only (docs/TESTING.md).
 *
 * It imports nothing from React or the device, like the rest of the world.
 */
import { mulberry32 } from "../lib/protocol/rng";
import { benchLandscape, benchPerformancePoint } from "./landscape";

/** What whoever drives the world decides about its live service. */
export interface LiveScript {
  /**
   * Where the made-up walk begins: `away`, above the lake, a long way from the flag; or
   * `flag`, already on it (a start with no way to go).
   */
  start: "away" | "flag";
  /** The room is never analysed: no window is ever placed. */
  silent: boolean;
  /**
   * From this window on the service says the map was drawn again (another epoch):
   * every window after it is on a drawing the flag was not chosen on. Null: never.
   */
  redrawnAt: number | null;
  /** Windows spent around the start before the walk sets off: the block's baseline. */
  baseline: number;
  /** How many times faster than its own pace the walk goes (a test's shorter block). */
  pace: number;
}

type Frame = Record<string, unknown>;
type Role = "producer" | "observer";

/** Samples in a window's step: one second at the headband's 256 Hz. */
const STEP_SAMPLES = 256;
/** Seconds of signal before the first window: a window is four seconds long. */
const WARM_UP_S = 4;
/** Windows between two `landscape` frames. */
const LANDSCAPE_EVERY = 30;
/** Windows spent around the start before the walk sets off: a little over a minute. */
export const WALK_BASELINE = 62;
/**
 * Where the made-up walk starts when it starts away: on the edge of the meadow, just
 * above the lake. On land, and the way to either flag stays on land: whoever walks it
 * is drawn on the ground, not on the water.
 */
export const WALK_FROM: [number, number] = [-1.4, 0.3];

const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};

/**
 * How far along the straight way from the start to the flag the walk is at window
 * `k`, and how far beside it (in the map's units): the baseline, a first stretch up
 * to six tenths of the way, half a minute that wanders off and back to three tenths,
 * then the rest of the way, reached a minute and ten seconds later and kept.
 */
export function walkAt(
  k: number,
  baseline = WALK_BASELINE,
  pace = 1
): { along: number; beside: number } {
  const u = (k - baseline) * pace;
  if (u < 0) return { along: 0, beside: 0 };
  if (u < 50) return { along: 0.6 * smooth(u / 50), beside: 0 };
  if (u < 80) {
    const v = (u - 50) / 30;
    return { along: 0.6 - 0.3 * smooth(v), beside: 0.35 * Math.sin(Math.PI * v) };
  }
  return { along: 0.3 + 0.7 * smooth((u - 80) / 70), beside: 0 };
}

interface Sock {
  role: Role | null;
  room: Room | null;
  deliver(frame: Frame): void;
  shut(code: number): void;
}

interface Room {
  session: string;
  producer: Sock | null;
  observers: Set<Sock>;
  lastSeq: number;
  /** Samples of one channel received so far. */
  samples: number;
  /** Windows placed so far, on the map. */
  x: number[];
  y: number[];
  noise: [number, number];
  random: () => number;
  ended: boolean;
}

export class LiveRooms {
  script: LiveScript = {
    start: "away",
    silent: false,
    redrawnAt: null,
    baseline: WALK_BASELINE,
    pace: 1,
  };
  /** Chunks each session's room took from its producer. */
  readonly chunks = new Map<string, number>();
  private readonly tickets = new Map<string, { session: string; role: Role }>();
  private readonly rooms = new Map<string, Room>();
  private serial = 0;
  /** A socket to these rooms, where the network's `WebSocket` would be. */
  readonly Socket: typeof WebSocket;

  constructor() {
    this.Socket = socketTo(this) as unknown as typeof WebSocket;
  }

  /** A ticket for one socket to one session's room, as the two ticket routes answer. */
  issue(session: string, role: Role): Frame {
    const ticket = `bench-ticket-${(this.serial += 1)}`;
    this.tickets.set(ticket, { session, role });
    return {
      ticket,
      ws_path: `/live/sessions/${session}`,
      expires_in: 300,
      protocol: 2,
    };
  }

  /** The session finished over HTTP: its room closes at once. */
  finished(session: string): void {
    const room = this.rooms.get(session);
    if (!room) return;
    room.ended = true;
    room.producer?.shut(4409);
    for (const observer of [...room.observers]) observer.shut(4409);
    this.rooms.delete(session);
  }

  /** The windows placed in a session's room so far, as `[x, y]`. */
  placed(session: string): [number, number][] {
    const room = this.rooms.get(session);
    return room ? room.x.map((x, i) => [x, room.y[i]]) : [];
  }

  // ---- the gateway ---------------------------------------------------------------

  /** A socket's first frame: its ticket. Answers the close code when it is refused. */
  join(sock: Sock, hello: Frame): number | null {
    const ticket = typeof hello.ticket === "string" ? hello.ticket : "";
    const found = this.tickets.get(ticket);
    // a ticket opens one socket, once
    this.tickets.delete(ticket);
    if (!found) return 4401;
    let room = this.rooms.get(found.session);
    if (!room) {
      room = {
        session: found.session,
        producer: null,
        observers: new Set(),
        lastSeq: -1,
        samples: 0,
        x: [],
        y: [],
        noise: [0, 0],
        random: mulberry32(20261224),
        ended: false,
      };
      this.rooms.set(found.session, room);
    }
    sock.role = found.role;
    sock.room = room;
    if (found.role === "producer") {
      // another connection of the same person takes the room over
      room.producer?.shut(4423);
      room.producer = sock;
      sock.deliver({
        type: "hello",
        v: 2,
        role: "producer",
        resumed: room.lastSeq >= 0,
        last_seq: room.lastSeq,
        observers: room.observers.size,
        pause_on_lost_sight: false,
      });
      for (const observer of room.observers)
        observer.deliver({ type: "room", producer: "on", landscape: true });
      return null;
    }
    room.observers.add(sock);
    sock.deliver({
      type: "hello",
      v: 2,
      role: "observer",
      you: "bench-user",
      command: false,
      commander: null,
      observers: room.observers.size,
      analysed: !this.script.silent,
      landscape: true,
      pause_on_lost_sight: false,
      producer: room.producer ? "on" : null,
      plan: null,
      state: null,
    });
    room.producer?.deliver({
      type: "presence",
      observers: room.observers.size,
      pause_on_lost_sight: false,
    });
    return null;
  }

  /** A frame from a socket that has joined. */
  take(sock: Sock, frame: Frame): void {
    const room = sock.room;
    if (!room || room.ended || sock.role !== "producer") return;
    if (frame.type === "end") {
      room.ended = true;
      for (const observer of [...room.observers]) {
        observer.deliver({ id: this.id(room), type: "end" });
        observer.shut(1000);
      }
      return;
    }
    if (frame.type !== "chunk") return;
    const seq = Number(frame.seq);
    const eeg = frame.eeg as number[][] | undefined;
    if (!Array.isArray(eeg) || eeg.length !== 4 || !Number.isInteger(seq)) {
      sock.deliver({ type: "error", code: "bad_chunk:channels" });
      return;
    }
    if (seq <= room.lastSeq) return; // a re-send: the room has it
    room.lastSeq = seq;
    this.chunks.set(room.session, (this.chunks.get(room.session) ?? 0) + 1);
    room.samples += eeg[0].length;
    // a room is analysed only while somebody observes it
    if (this.script.silent || room.observers.size === 0) return;
    while (room.samples >= (WARM_UP_S + room.x.length) * STEP_SAMPLES) this.place(room);
  }

  leave(sock: Sock): void {
    const room = sock.room;
    if (!room) return;
    sock.room = null;
    if (room.producer === sock) {
      room.producer = null;
      for (const observer of room.observers)
        observer.deliver({ type: "room", producer: room.ended ? "ended" : "lost" });
    } else if (room.observers.delete(sock))
      room.producer?.deliver({
        type: "presence",
        observers: room.observers.size,
        pause_on_lost_sight: false,
      });
  }

  private id(room: Room): string {
    return `${1_000_000 + room.x.length}-0`;
  }

  /** One more window on the map, told to whoever observes. */
  private place(room: Room): void {
    const k = room.x.length;
    const flag = benchPerformancePoint();
    const from = this.script.start === "flag" ? flag : WALK_FROM;
    const gauss = () =>
      Math.sqrt(-2 * Math.log(1 - room.random())) * Math.cos(2 * Math.PI * room.random());
    // a noise that remembers itself a little, as a person's place does
    const wide = this.script.start === "flag" ? 0.02 : 0.035;
    room.noise = [
      0.5 * room.noise[0] + wide * gauss(),
      0.5 * room.noise[1] + wide * gauss(),
    ];
    const { along, beside } =
      this.script.start === "flag"
        ? { along: 0, beside: 0 }
        : walkAt(k, this.script.baseline, this.script.pace);
    const dx = flag[0] - from[0];
    const dy = flag[1] - from[1];
    const far = Math.hypot(dx, dy) || 1;
    const x = from[0] + along * dx - (beside * dy) / far + room.noise[0];
    const y = from[1] + along * dy + (beside * dx) / far + room.noise[1];
    room.x.push(x);
    room.y.push(y);
    const frame = {
      id: this.id(room),
      type: "place",
      i: k,
      mx: Math.round(x * 1e4) / 1e4,
      my: Math.round(y * 1e4) / 1e4,
      lag_ms: 180,
    };
    for (const observer of room.observers) observer.deliver(frame);
    const windows = room.x.length;
    const redrawn = this.script.redrawnAt !== null && windows > this.script.redrawnAt;
    if (
      windows % LANDSCAPE_EVERY !== 0 &&
      !(redrawn && windows === this.script.redrawnAt! + 1)
    )
      return;
    // the person's landscape as this session has grown it, and which drawing it is
    const map = benchLandscape();
    const grown = {
      id: this.id(room),
      type: "landscape",
      live: true,
      bounds: map.bounds,
      grid: map.grid,
      categories: [],
      cells: [],
      epoch: map.epoch + (redrawn ? 1 : 0),
      change: "live",
      n_windows: map.n_windows + windows,
      n_regions: 4,
      sigma: map.sigma,
      trail: { t: room.x.map((_, i) => i), x: [...room.x], y: [...room.y] },
    };
    for (const observer of room.observers) observer.deliver(grown);
  }
}

/**
 * A socket class to `rooms`, with what the app's `LiveSocket` uses of a `WebSocket`.
 * Nothing is synchronous, as on a network: it opens a moment after it is made, and a
 * frame arrives a moment after it was sent.
 */
function socketTo(rooms: LiveRooms) {
  return class BenchSocket implements Sock {
    readyState = 0;
    onopen: (() => void) | null = null;
    onmessage: ((event: { data: string }) => void) | null = null;
    onclose: ((event: { code: number }) => void) | null = null;
    role: Role | null = null;
    room: Room | null = null;
    private joined = false;

    constructor(readonly url: string) {
      setTimeout(() => {
        if (this.readyState !== 0) return;
        this.readyState = 1;
        this.onopen?.();
      }, 0);
    }

    send(text: string): void {
      if (this.readyState !== 1) return;
      let frame: Frame;
      try {
        frame = JSON.parse(text) as Frame;
      } catch {
        return;
      }
      if (this.joined) return rooms.take(this, frame);
      this.joined = true;
      const refused = rooms.join(this, frame);
      if (refused !== null) this.shut(refused);
    }

    /** The app lets go of the socket. */
    close(): void {
      if (this.readyState === 3) return;
      this.readyState = 3;
      rooms.leave(this);
      // as a network's: the close is told, with the code the closing side gave
      const told = this.onclose;
      setTimeout(() => told?.({ code: 1000 }), 0);
    }

    deliver(frame: Frame): void {
      const data = JSON.stringify(frame);
      setTimeout(() => {
        if (this.readyState === 1) this.onmessage?.({ data });
      }, 0);
    }

    shut(code: number): void {
      if (this.readyState === 3) return;
      rooms.leave(this);
      setTimeout(() => {
        if (this.readyState === 3) return;
        this.readyState = 3;
        this.onclose?.({ code });
      }, 0);
    }
  };
}
