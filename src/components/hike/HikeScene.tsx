"use client";

/**
 * The picture of the trail to the flag: the person's island, the flag on the place they
 * are walking to, the dotted trail from where they started today, and their companion
 * on it. Twin of the phone app's `HikeScene`, drawn for a browser.
 *
 * The island is the picture of its 3D model whenever there is one (`ground.kind`
 * `"model"`): the picture, whole and still, and in front of it the block's own marks,
 * each placed by the picture's camera (`modelStage` in `scene.ts`). The dots lie on the
 * land as the camera sees it, the flag stands on its place, and the companion has a
 * soft shadow under the feet: they stand on the land, not above it. Nothing is hidden
 * behind a hill. Without a picture of the model the island is drawn flat, from above.
 *
 * It is the plane of the older neurofeedback pictures (`PlaneFeedback`) told as a
 * walk: the companion's place on the trail is what the plane's height is, and it is all
 * that moves. The island, the flag and the trail are still, and nothing here changes
 * its light: a picture that does not brighten cannot flash. The walker's own pace is
 * limited where it is computed (`lib/hike/walk.ts`); between two places they glide, in
 * a straight line of time, unless motion is off.
 */
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Character } from "@/components/cast/Character";
import type { Who } from "@/components/cast/shapes";
import type { FlatShapes } from "@/components/island/flat";
import { type HikeRun, WALK_TICK_MS } from "@/lib/hike/run";
import type { ModelPicture } from "@/lib/islandPicture";
import { FlatGround } from "./FlatGround";
import styles from "./hike.module.css";
import {
  FIGURE,
  FLAG,
  MODEL_WIDTH,
  ROOM,
  SHADOW,
  type Stage,
  type TrailShapes,
  WALKER,
  shareOf,
} from "./scene";

const INK = "#1c2548";
const PAPER = "#fcf9f1";
const CLOTH = "#f6c877";

/** What the island is shown as. */
export type SceneGround =
  | { kind: "flat"; shapes: FlatShapes }
  | {
      kind: "model";
      picture: ModelPicture;
      /** The picture is on screen: until then nothing is drawn on it. */
      shown: boolean;
      onShown: () => void;
      /** The picture did not come: whoever holds the scene draws the island flat. */
      onFailed: () => void;
    };

/** The address of a model's picture: here it always comes by a link. */
export function pictureUrl(picture: ModelPicture): string | undefined {
  return typeof picture.source === "object" ? picture.source.uri : undefined;
}

/** A shadow on the land: darkest in its middle, gone at its rim. */
function Shade({ id }: { id: string }) {
  return (
    <defs>
      <radialGradient id={id} cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor={INK} stopOpacity={SHADOW.opacity} />
        <stop offset="1" stopColor={INK} stopOpacity={0} />
      </radialGradient>
    </defs>
  );
}

export function HikeScene({
  ground,
  stage,
  flag,
  trail,
  run,
  who,
  label,
}: {
  ground: SceneGround;
  /** The picture's box and its rule for placing a point of the map. */
  stage: Stage;
  /** Where the flag stands, in drawing units. */
  flag: { x: number; y: number };
  /** The trail, once the start is fixed; null before. */
  trail: TrailShapes | null;
  run: HikeRun;
  who: Who;
  /** What the picture shows, said by a screen reader. */
  label: string;
}) {
  // the picture's box on the screen, once it is laid out; a phone's width until then
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const laid = el.getBoundingClientRect().width;
      if (laid > 0)
        setWidth((now) => (Math.abs(laid - now) > 0.5 ? laid : now));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  const height = (width * stage.height) / stage.width;
  const model = ground.kind === "model";
  // on the model nothing is drawn before its picture is there to draw on
  const marks = !model || ground.shown;
  return (
    <div
      ref={box}
      data-testid="hike-scene"
      role="img"
      aria-label={label}
      className={styles.scene}
      style={{ aspectRatio: stage.width / stage.height }}
    >
      {model ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- a presigned render, shown as it is */}
          <img
            data-testid="hike-ground-model"
            className={styles.ground}
            src={pictureUrl(ground.picture)}
            alt=""
            draggable={false}
            onLoad={ground.onShown}
            onError={ground.onFailed}
          />
          {marks && <ModelMarks stage={stage} flag={flag} trail={trail} />}
        </>
      ) : (
        <>
          <div className={styles.ground}>
            <FlatGround shapes={ground.shapes} flag={flag} />
          </div>
          {trail && (
            <svg
              data-testid="hike-trail"
              className={styles.ground}
              viewBox={stage.viewBox}
              aria-hidden
            >
              <path
                d={trail.dots}
                fill={PAPER}
                stroke={INK}
                strokeWidth={1.4}
              />
            </svg>
          )}
        </>
      )}
      {trail && marks && (
        <Walker
          run={run}
          who={who}
          trail={trail}
          stage={stage}
          width={width}
          height={height}
        />
      )}
    </div>
  );
}

/**
 * What the block draws on the model's picture, in front of it: the trail's dots lying
 * on the land, and the flag with the small shadow of its foot. It has room round the
 * picture's own box (`ROOM`), so a flag on the highest ground is drawn whole.
 */
function ModelMarks({
  stage,
  flag,
  trail,
}: {
  stage: Stage;
  flag: { x: number; y: number };
  trail: TrailShapes | null;
}) {
  const shade = `shade${useId().replace(/\W/g, "")}`;
  const room = (ROOM / stage.width) * 100;
  const tall = (ROOM / stage.height) * 100;
  return (
    <svg
      data-testid="hike-marks"
      aria-hidden
      style={{
        position: "absolute",
        left: `${-room}%`,
        top: `${-tall}%`,
        width: `${100 + 2 * room}%`,
        height: `${100 + 2 * tall}%`,
        pointerEvents: "none",
      }}
      viewBox={`${-ROOM} ${-ROOM} ${stage.width + 2 * ROOM} ${stage.height + 2 * ROOM}`}
    >
      <Shade id={shade} />
      {trail && (
        <path
          data-testid="hike-trail"
          d={trail.dots}
          fill={PAPER}
          stroke={INK}
          strokeWidth={1.4}
        />
      )}
      <ellipse
        cx={flag.x}
        cy={flag.y}
        rx={SHADOW.flag}
        ry={SHADOW.flag * stage.lie}
        fill={`url(#${shade})`}
      />
      <g data-testid="island-flag" transform={`translate(${flag.x} ${flag.y})`}>
        <path
          d={FLAG.pole}
          stroke={INK}
          strokeWidth={4}
          strokeLinecap="round"
        />
        <path
          d={FLAG.cloth}
          fill={CLOTH}
          stroke={INK}
          strokeWidth={2}
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

/** Where a share of the way (0 to 1) is, between the steps the trail was cut into. */
export function alongSteps(
  steps: readonly { left: number; top: number }[],
  place: number
): { left: number; top: number } {
  const at = Math.max(0, Math.min(1, place)) * (steps.length - 1);
  const before = Math.min(steps.length - 1, Math.floor(at));
  const after = Math.min(steps.length - 1, before + 1);
  const part = at - before;
  return {
    left: steps[before].left + (steps[after].left - steps[before].left) * part,
    top: steps[before].top + (steps[after].top - steps[before].top) * part,
  };
}

/** The companion on the trail: their feet on the place the run says. */
function Walker({
  run,
  who,
  trail,
  stage,
  width,
  height,
}: {
  run: HikeRun;
  who: Who;
  trail: TrailShapes;
  stage: Stage;
  width: number;
  height: number;
}) {
  const place = useSyncExternalStore(
    run.subscribePlace,
    () => run.place,
    () => run.place
  );
  const shade = `shade${useId().replace(/\W/g, "")}`;
  // small on their own island, and no smaller on a wide window than on a phone
  const tall = WALKER * Math.max(1, width / MODEL_WIDTH);
  const wide = (tall * FIGURE.width) / FIGURE.height;
  const feet = (tall * FIGURE.feet) / FIGURE.height;
  const steps = trail.steps.map((step) => shareOf(stage, step));
  // the trail was cut into places an even share of the way apart (`WALK_STEPS`)
  const at = alongSteps(steps, place);
  // on the model the feet have a shadow on the land, as wide as the camera sees it
  const shadow = stage.ground === "model" ? tall * SHADOW.rx : 0;
  return (
    <div
      // what a test reads: where on the trail the walker is drawn, 0 to 1
      data-testid="hike-walker"
      data-place={place.toFixed(3)}
      className={styles.walker}
      style={{
        width: wide,
        height: tall + shadow * stage.lie,
        // the figure's feet stand on the place: its box is hung from there
        transform: `translate(${at.left * width - wide / 2}px, ${at.top * height - tall + feet}px)`,
        // each move is drawn over the time until the next one, evenly
        transitionDuration: `${WALK_TICK_MS}ms`,
      }}
    >
      {shadow > 0 && (
        <svg
          data-testid="hike-walker-shadow"
          aria-hidden
          width={2 * shadow}
          height={2 * shadow * stage.lie}
          style={{
            position: "absolute",
            left: wide / 2 - shadow + tall * SHADOW.lean,
            top: tall - feet - shadow * stage.lie,
          }}
        >
          <Shade id={shade} />
          <ellipse
            cx={shadow}
            cy={shadow * stage.lie}
            rx={shadow}
            ry={shadow * stage.lie}
            fill={`url(#${shade})`}
          />
        </svg>
      )}
      <Character
        who={who}
        pose="walk"
        headband
        size={tall}
        flip={trail.leftward}
        style={{ position: "relative" }}
      />
    </div>
  );
}
