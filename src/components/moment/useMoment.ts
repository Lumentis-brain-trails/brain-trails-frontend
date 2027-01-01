"use client";

/**
 * The session's end of the moment with Frank (backend plan V6, D10): it listens while the
 * person plays and says, when a round ends, whether Frank is there.
 *
 * For whoever builds the session with the headband. The whole of the wiring:
 *
 * ```tsx
 * const allowed = useMomentAllowed();                 // flags `moment` and `neurofeedback`
 * const frank = useMoment({ enabled: allowed, person: me.id, signal, emit });
 *
 * frank.restStarted();  frank.restEnded();            // around each EYES OPEN rest
 * frank.roundStarted({ measurement: true });          // the measured round: he never comes
 * frank.roundStarted();                               // any other game
 * if (frank.roundEnded({ next: hasAnotherGame }))     // after the round's own block_end
 *   ...                                               // show the component, hold the game
 *
 * {frank.moment && (
 *   <MomentWithFrank {...frank.moment} signal={signal} emit={emit} next={gameName} />
 * )}
 * ```
 *
 * - `signal` is the runner's `EegFeed` (`useMuse`'s packets); absent, Frank never comes.
 * - `emit` writes on the session's timeline. The moment happens **between** two steps, so
 *   it must reach the run's sink directly: `RunLog.emit` drops what belongs to no step.
 * - when `frank.moment` goes back to null the pause is over: start the next game.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NeurofeedbackEngine, SFREQ } from "@/lib/neurofeedback/engine";
import {
  LISTEN_CONFIG,
  type MomentAnswer,
  type MomentEvent,
  type MomentState,
  momentStart,
  momentStep,
  refusedToday,
  rememberRefusal,
} from "@/lib/neurofeedback/moment";
import type { MarkerDraft } from "@/lib/protocol/marker";
import type { EegFeed } from "@/lib/protocol/types";
import { useWorkspaceConfig } from "@/lib/workspace";

export type MomentEmit = (draft: MarkerDraft, atHostMs?: number) => void;

/** What `MomentWithFrank` needs from the hook; spread it. */
export interface MomentOffer {
  /** 1 or 2: which of the session's moments this is. */
  number: number;
  /** The person's threshold, from this session's rests. */
  threshold: number;
  onAnswer: (answer: MomentAnswer) => void;
  /** The pause is over, or there was none: on with the next game. */
  onDone: () => void;
}

export interface MomentControls {
  restStarted(): void;
  restEnded(): void;
  roundStarted(round?: { measurement?: boolean }): void;
  /** True when Frank is there: `moment` is set, and the next game waits. */
  roundEnded(round: { next: boolean }): boolean;
  moment: MomentOffer | null;
}

/** Whether this workspace has the moment at all. False while the answer is on its way. */
export function useMomentAllowed(): boolean {
  const features = useWorkspaceConfig().data?.features;
  return features?.moment === true && features?.neurofeedback === true;
}

const localStore = () => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};

export function useMoment({
  enabled,
  person,
  signal,
  emit,
}: {
  enabled: boolean;
  /** The account's id: "not again today" is remembered for this person on this device. */
  person: string;
  signal: EegFeed | undefined;
  emit: MomentEmit;
}): MomentControls {
  const state = useRef<MomentState | null>(null);
  const say = useRef(emit);
  useEffect(() => {
    say.current = emit;
  });
  const [moment, setMoment] = useState<{
    number: number;
    threshold: number;
  } | null>(null);

  const step = useCallback(
    (event: MomentEvent) => {
      state.current = momentStep(
        state.current ?? momentStart(refusedToday(person, localStore())),
        event
      );
      return state.current;
    },
    [person]
  );

  useEffect(() => {
    if (!enabled || !signal) return;
    let engine = new NeurofeedbackEngine(LISTEN_CONFIG);
    return signal.subscribe((packet) => {
      // it counts its own half hour out; a longer session goes on listening
      if (engine.done) engine = new NeurofeedbackEngine(LISTEN_CONFIG);
      for (const output of engine.push(packet))
        if (output.type === "update")
          step({
            type: "sample",
            sample: {
              at: output.update.sampleEnd / SFREQ,
              smoothed: output.update.smoothed,
              gated: output.update.gated !== null,
            },
          });
    });
  }, [enabled, signal, step]);

  const controls = useMemo(
    () => ({
      restStarted: () => void step({ type: "rest_started" }),
      restEnded: () => void step({ type: "rest_ended" }),
      roundStarted: ({ measurement = false } = {}) =>
        void step({ type: "round_started", measurement }),
      roundEnded: ({ next }: { next: boolean }) => {
        const after = step({ type: "round_ended", next });
        if (!enabled || !after.asking || after.threshold === null) return false;
        const number = after.offers;
        setMoment({ number, threshold: after.threshold });
        say.current({
          label: "moment_offered",
          kind: "stage",
          meta: { number, threshold: after.threshold },
        });
        return true;
      },
    }),
    [enabled, step]
  );

  const onAnswer = useCallback(
    (answer: MomentAnswer) => {
      step({ type: "answered", answer });
      if (answer === "keep_playing") rememberRefusal(person, localStore());
      say.current({
        label: "moment_answered",
        kind: "response",
        meta: { answer },
      });
    },
    [person, step]
  );
  const onDone = useCallback(() => setMoment(null), []);

  return {
    ...controls,
    moment: moment && { ...moment, onAnswer, onDone },
  };
}
