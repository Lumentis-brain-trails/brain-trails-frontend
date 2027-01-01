// Copied from brain-trails-app/src/lib/live/wire.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * Which socket the live room is reached through.
 *
 * On a phone it is React Native's own `WebSocket`, to the API's public host (`GET
 * /config` -> `live_url`). Whoever stands where the live service would be gives
 * another: a test, and the test world of a bench build, whose room lives in memory and
 * reaches no network (`src/bench/liveRoom.ts`). It decides nothing about whether there
 * is a live service (that is the backend's answer), only what a socket to it is.
 */
let given: typeof WebSocket | null = null;

/** Put a socket of one's own where the network's would be; null puts the network's back. */
export function liveSocketIs(impl: typeof WebSocket | null): void {
  given = impl;
}

/** The socket to open a live room with; undefined is the platform's own. */
export function liveSocket(): typeof WebSocket | undefined {
  return given ?? undefined;
}
