// Copied from brain-trails-app/src/lib/live/position.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * Where the person is on their own landscape, window by window, for a neurofeedback
 * block (backend V4-0010): the phone observes its own session's room and hands each
 * window the live service places on the person's map to whoever listens.
 *
 * The EEG model does not run on the phone. The phone sends the headband's signal to
 * the room as its producer (`producer.ts`), and a room is analysed only while somebody
 * observes it, so the phone is also its own observer: this class is that second
 * socket. It is the webapp's `usePositionFeed` and `useLiveRoom` without React and
 * without the carer's console: the room's frames go through the same reducer
 * (`room.ts`), a reconnect resumes from the stream ids last seen, and a window is told
 * once, by its index, whatever the room does with it afterwards (a `landscape` frame
 * re-sends every window on the grown map; those already told are not told again).
 *
 * The epoch rule: a point carries the epoch of the map the live service placed it on,
 * once the service has sent its own grown map (a `landscape` frame, every 30 windows),
 * and null before. The engine holds every window placed on another drawing than the
 * targets' (`no_map`), as the webapp's does.
 *
 * Times are on the app's one host clock (`hostNow`), the clock of the headband's
 * packets, so the engine can find the second of signal a window was made of.
 */
import { api } from "@/lib/api";
import type { LandscapePoint } from "@/lib/neurofeedback/landscape";
import { hostNow } from "@/lib/protocol/hostClock";

import { type RoomView, applyFrame, emptyRoom } from "./room";
import { type LiveFrame, LiveSocket, type SocketState, type Ticket } from "./socket";
import { liveSocket } from "./wire";

export interface PositionRoomOptions {
  sessionId: string;
  /** `GET /config`'s `live_url`. */
  baseUrl: string;
  onState?: (state: SocketState, code?: number) => void;
  /** For tests. */
  now?: () => number;
  ticket?: () => Promise<Ticket>;
  WebSocketImpl?: typeof WebSocket;
}

export class PositionRoom {
  private readonly socket: LiveSocket;
  private readonly listeners = new Set<(point: LandscapePoint) => void>();
  private readonly now: () => number;
  private room: RoomView = emptyRoom();
  private told = -1;

  constructor(options: PositionRoomOptions) {
    this.now = options.now ?? hostNow;
    this.socket = new LiveSocket({
      baseUrl: options.baseUrl,
      ticket:
        options.ticket ??
        (() =>
          api.post<Ticket>(
            `sessions/${options.sessionId}/live/observer-ticket`,
            {},
            { lostSignIn: "throw" }
          )),
      // a reconnect goes on from where the room was last heard
      hello: () => ({ since: this.room.since }),
      onFrame: (frame) => this.onFrame(frame),
      onState: options.onState,
      WebSocketImpl: options.WebSocketImpl ?? liveSocket(),
    });
  }

  /** The room as the frames have told it so far. */
  get view(): RoomView {
    return this.room;
  }

  start(): void {
    this.socket.start();
  }

  close(): void {
    this.listeners.clear();
    this.socket.close();
  }

  /** Each new window on the person's map, once, in order. */
  subscribe(listener: (point: LandscapePoint) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private onFrame(frame: LiveFrame): void {
    this.room = applyFrame(this.room, frame, this.now());
    this.tell();
  }

  private tell(): void {
    const { map, hasLandscape, landscape, lagMs } = this.room;
    const now = this.now();
    let newest = this.told;
    while (typeof map.x[newest + 1] === "number" && typeof map.y[newest + 1] === "number")
      newest += 1;
    for (let i = this.told + 1; i < map.x.length; i += 1) {
      const x = map.x[i];
      const y = map.y[i];
      if (typeof x !== "number" || typeof y !== "number") break; // a hole: wait for it
      this.told = i;
      const point: LandscapePoint = {
        i,
        x,
        y,
        // a burst's older windows ended a second apart before the newest
        hostMs: now - (newest - i) * 1000,
        arrivalMs: now,
        lagMs,
        ownMap: hasLandscape,
        epoch: landscape?.epoch ?? null,
      };
      for (const listener of [...this.listeners]) listener(point);
    }
  }
}
