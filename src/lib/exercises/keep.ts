/**
 * Keeping what a game reports for the person: a round, and the level it ends on.
 *
 * One that cannot be sent (no connection, a sign-in that ran out, the server not well)
 * stays on this device and goes later (`roundOutbox`, which the person's shell delivers
 * when it opens and when the page is looked at again). A refusal is final: the server
 * would say the same tomorrow. Whose it is, is read before it is sent: by the time the
 * answer comes somebody else may have signed in.
 *
 * `reportsSettled` is for whoever shows what the reports change (the stars, the week, the
 * month): asked again before they arrived, the server would answer as before the round.
 */
import { ApiRequestError, api } from "@/lib/api";
import type { RoundIn } from "@/lib/exercises/rounds";
import { holdLevel, holdRound } from "@/lib/roundOutbox";
import { accountHere } from "@/lib/whose";

const refused = (error: unknown) =>
  error instanceof ApiRequestError &&
  error.status >= 400 &&
  error.status < 500 &&
  ![401, 408, 429].includes(error.status);

let settled: Promise<unknown> = Promise.resolve();

function send(call: Promise<unknown>, hold: () => void): void {
  const done = call.then(
    () => undefined,
    (error: unknown) => {
      if (!refused(error)) hold();
    }
  );
  settled = settled.then(() => done);
}

export function keepRound(slug: string, round: RoundIn): void {
  const account = accountHere();
  send(api.post(`me/exercise-rounds/${slug}`, round), () =>
    holdRound(slug, round, account)
  );
}

export function keepLevel(slug: string, level: number): void {
  const account = accountHere();
  send(api.put(`me/exercise-levels/${slug}`, { level }), () =>
    holdLevel(slug, level, account)
  );
}

/** Resolves when every report made so far has arrived, was refused or is held here. */
export function reportsSettled(): Promise<unknown> {
  return settled;
}
