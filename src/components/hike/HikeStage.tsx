"use client";

/**
 * The stage of the trail to the flag: the person's island, a minute of sitting still,
 * then their companion walking the day's trail for as long as the block lasts. Twin of
 * the phone app's `HikeStage`.
 *
 * The island is the picture of its 3D model when there is one of this drawing
 * (`model`); it is waited for a few seconds, and when it does not come the island is
 * drawn flat, as it is without one. The block starts once its ground is on screen, and
 * writes which it was (`nf_start`, `ground`).
 *
 * - while the room is being joined it says so, in one quiet line;
 * - during the baseline nothing depends on the signal: the island and the flag are
 *   shown, the trail is not (it does not exist yet), and a thin line fills as the
 *   minute goes by: a line, not a figure to watch;
 * - when the start is fixed the trail is drawn, once, and the companion stands at its
 *   start;
 * - during the walk the companion's place is the reading; a window that was held (a
 *   noisy second) keeps them where they are and one quiet line says how to help;
 * - reaching the flag ends nothing: the walker stands there while the reading says so,
 *   and the block ends when its time is over.
 *
 * No number is shown, nothing is called good or bad, and the only thing that moves is
 * the walker. A pause holds the walk (its time does not run); "That is enough for
 * today" ends it and keeps what was walked.
 */
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { NAME, type Who } from "@/components/cast/shapes";
import { BigButton, GlassIcon, Panel, Screen } from "@/components/glass";
import { flatShapes } from "@/components/island/flat";
import { Moment } from "@/components/moments/Moment";
import type { BrainLandscape } from "@/lib/brainLandscape";
import type { HikeTarget } from "@/lib/hike/block";
import type { GroundKind } from "@/lib/hike/ground";
import { type HikeEnd, HikeRun, type HikeView } from "@/lib/hike/run";
import { type Island, terrainOf } from "@/lib/island";
import type { ModelPicture } from "@/lib/islandPicture";
import type { BandPacket } from "@/lib/muse/band";
import type { MarkerDraft } from "@/lib/protocol/marker";
import { HikeScene, type SceneGround } from "./HikeScene";
import styles from "./hike.module.css";
import { flagOnPicture, flatStage, modelStage, trailShapes } from "./scene";

/** How long the model's picture is waited for before the island is drawn flat. */
export const MODEL_WAIT_MS = 8000;

/** The words of each ending; an ending not listed here says the session's own. */
const END_WORDS = {
  duration: "duration",
  on_flag: "on_flag",
  no_line: "no_line",
  baseline_failed: "baseline_failed",
  unavailable: "unavailable",
  timeout: "unavailable",
  headband_lost: "headband_lost",
} as const satisfies Partial<Record<HikeEnd, string>>;

export function HikeStage({
  sessionId,
  baseUrl,
  map,
  target,
  ground,
  model,
  who,
  signal,
  connected,
  emit,
  onEnd,
}: {
  sessionId: string;
  /** `GET /config`'s `live_url`. */
  baseUrl: string;
  map: BrainLandscape;
  target: HikeTarget;
  /** The island the trail is drawn on: this map's own drawing (`groundOf`). */
  ground: Island;
  /** The picture of that island's 3D model (`modelFor`); null draws the island flat. */
  model: ModelPicture | null;
  /** Who walks: the person's companion. */
  who: Who;
  /** The headband's raw signal, a packet at a time. */
  signal: (listener: (packet: BandPacket) => void) => () => void;
  /** The headband is still on. */
  connected: boolean;
  /** Writes on the session's timeline, between its steps. */
  emit: (draft: MarkerDraft, atHostMs?: number) => void;
  /** The person read how it ended and goes on: the session closes. */
  onEnd: (how: HikeEnd) => void;
}) {
  const t = useTranslations("hike");
  const tGame = useTranslations("kinds.exercise");
  const tSession = useTranslations("training.session");
  // the island's ground and its flat shapes, from this drawing alone
  const picture = useMemo(() => {
    const terrain = terrainOf(ground);
    return { terrain, shapes: flatShapes(terrain) };
  }, [ground]);
  const [run] = useState(
    () => new HikeRun({ sessionId, baseUrl, map, target, signal, emit })
  );
  const view = useSyncExternalStore<HikeView>(
    run.subscribe,
    () => run.view,
    () => run.view
  );

  // the model's picture: waited for, on screen, or given up for the flat island
  const [seen, setSeen] = useState<"wait" | "shown" | "failed">("wait");
  const kind: GroundKind = model && seen !== "failed" ? "model" : "flat";
  useEffect(() => {
    if (!model || seen !== "wait") return;
    const timer = setTimeout(() => setSeen("failed"), MODEL_WAIT_MS);
    return () => clearTimeout(timer);
  }, [model, seen]);
  // the island is drawn first: the field is then built with it on screen
  const drawn = kind === "flat" || seen === "shown";
  useEffect(() => {
    if (drawn) run.start(kind);
  }, [drawn, kind, run]);
  // the screen is going, whatever was happening: the block is closed, once
  useEffect(() => () => run.dispose(), [run]);
  // a headband that came off ends the walk; what was walked is kept
  useEffect(() => {
    if (!connected) run.bandLost();
  }, [connected, run]);
  // the page left the screen (another tab, the phone locked): the person resumes, not a timer
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) run.pause();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [run]);

  // the picture's box, and the rule that puts a point of the map in it
  const stage = useMemo(
    () =>
      model && kind === "model"
        ? modelStage(picture.terrain, model)
        : flatStage(picture.terrain, picture.shapes),
    [picture, model, kind]
  );
  const trail = useMemo(
    () => (view.trail ? trailShapes(stage, view.trail) : null),
    [stage, view.trail]
  );
  // before the trail is set the flag is on the map's first place; then on the one the
  // trail reaches
  const flag = useMemo(
    () => trail?.flag ?? flagOnPicture(stage, target.points[0]),
    [stage, trail, target]
  );
  const shownAs = useMemo<SceneGround>(
    () =>
      model && kind === "model"
        ? {
            kind: "model",
            picture: model,
            shown: seen === "shown",
            onShown: () => setSeen((now) => (now === "wait" ? "shown" : now)),
            onFailed: () => setSeen((now) => (now === "wait" ? "failed" : now)),
          }
        : { kind: "flat", shapes: picture.shapes },
    [picture, model, kind, seen]
  );
  const name = NAME[who];

  if (view.end) {
    const end = view.end;
    const words =
      end in END_WORDS ? END_WORDS[end as keyof typeof END_WORDS] : null;
    return (
      <Moment
        key={end}
        moment={end === "duration" ? "done" : "between"}
        who={who}
        headband
        pose={end === "duration" ? "celebrate" : "rest"}
        title={words ? t(`end.${words}.title`) : tSession("enoughTitle")}
        text={words ? t(`end.${words}.text`) : tSession("enoughText")}
      >
        <BigButton onClick={() => onEnd(end)}>{t("end.continue")}</BigButton>
      </Moment>
    );
  }

  const walking = view.stage === "walk";
  const note = view.held
    ? t(`held.${view.held === "no_map" ? "no_map" : "amplitude"}`, { name })
    : walking && view.onCourse
      ? t("walk.onCourse")
      : !walking && view.waiting
        ? t("ready.connecting")
        : !walking && view.extended
          ? t("ready.extended")
          : null;

  return (
    // the sun small in the corner the pause leaves free: nothing of the backdrop stands
    // behind the island
    <Screen
      horizon={320}
      sun={{ x: 0.1, y: 0.1, r: 22 }}
      className={styles.column}
    >
      <div className={styles.top}>
        {!view.paused && (
          <button
            type="button"
            className={`${styles.pause} pressable`}
            aria-label={tGame("pause")}
            onClick={() => run.pause()}
          >
            <GlassIcon name="pause" size={24} stroke={2.6} />
          </button>
        )}
      </div>
      <HikeScene
        ground={shownAs}
        stage={stage}
        flag={flag}
        trail={trail}
        run={run}
        who={who}
        label={walking ? t("picture.walk", { name }) : t("picture.ready")}
      />
      <Panel tone="strong" solid className="flex flex-col gap-1.5">
        <h1 className="g-heading m-0">
          {walking ? t("walk.title") : t("ready.title")}
        </h1>
        <p className="g-body m-0">
          {walking ? t("walk.text", { name }) : t("ready.text")}
        </p>
        <p className={`g-small m-0 ${styles.note}`} aria-live="polite">
          {note}
        </p>
        <div
          data-testid={`hike-time:${view.stage}`}
          className={styles.track}
          aria-hidden
        >
          <div
            className={styles.gone}
            style={{
              width: `${Math.round(Math.max(0, Math.min(1, view.progress)) * 100)}%`,
            }}
          />
        </div>
      </Panel>
      {view.paused && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tGame("paused")}
          className={styles.paused}
        >
          <p className="g-title m-0">{tGame("paused")}</p>
          <p className="g-body m-0">{tGame("pausedText")}</p>
          <div className={styles.pausedButtons}>
            <BigButton icon="play" onClick={() => run.resume()}>
              {tGame("resume")}
            </BigButton>
            <BigButton kind="quiet" onClick={() => run.stop()}>
              {tSession("stop")}
            </BigButton>
          </div>
        </div>
      )}
    </Screen>
  );
}
