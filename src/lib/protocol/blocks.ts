/**
 * Config schemas of the block kinds added with protocol trees (sprint S18).
 *
 * They live here rather than beside their renderers so they can be unit-tested and
 * exported as JSON Schema (`schemas/blocks.schema.json`) without importing React. The
 * backend validates stored block configs against that export, so a field added here is
 * a field the backend accepts after the paired copy - nothing is kept in sync by hand.
 *
 * Every user-facing string a kind shows by itself comes from `messages/en.json`
 * (`kinds.*`); strings in a config are protocol content and shown as written.
 */

import { z } from "zod";

/**
 * Library media ids are UUIDs, accepted loosely (`z.guid`) so the templates' placeholder
 * ids (`00000000-...-000000000001`) are valid too.
 */
export const mediaIdSchema = z.guid();

/**
 * A media-backed config names a library item (`media_id`, bound to `src` before the run
 * by `bindMedia`) or, for protocols written as code, a URL directly.
 */
export const mediaRefShape = {
  src: z.string().min(1).optional(),
  media_id: mediaIdSchema.optional(),
};

/** The `anyOf` the refinement below enforces, repeated for the JSON Schema export. */
export const MEDIA_REF_JSON = {
  anyOf: [{ required: ["src"] }, { required: ["media_id"] }],
};

export function hasMediaRef(config: { src?: string; media_id?: string }) {
  return config.src !== undefined || config.media_id !== undefined;
}

export const MEDIA_REF_MESSAGE = "either src or media_id is required";

export const fixationConfigSchema = z.object({
  duration_s: z.number().positive().default(1),
});
export type FixationConfig = z.infer<typeof fixationConfigSchema>;

export const baselineConfigSchema = z.object({
  eyes: z.enum(["open", "closed"]).default("open"),
  duration_s: z.number().positive().default(60),
  /** With eyes closed, a short tone says when it is over. */
  end_tone: z.boolean().default(true),
});
export type BaselineConfig = z.infer<typeof baselineConfigSchema>;

export const restConfigSchema = z
  .object({
    mode: z.enum(["timed", "self_paced"]).default("timed"),
    /** Required when timed; ignored when self-paced. */
    duration_s: z.number().positive().optional(),
    /** Optional protocol copy shown during the rest. */
    message: z.string().min(1).optional(),
  })
  .refine((c) => c.mode !== "timed" || c.duration_s !== undefined, {
    message: "a timed rest needs duration_s",
    path: ["duration_s"],
  })
  .meta({
    if: { properties: { mode: { const: "timed" } } },
    then: { required: ["duration_s"] },
  });
export type RestConfig = z.infer<typeof restConfigSchema>;

export const countdownConfigSchema = z.object({
  /** Counts `from`, `from - 1`, ... 1, one per second. */
  from: z.number().int().min(1).max(60).default(3),
});
export type CountdownConfig = z.infer<typeof countdownConfigSchema>;

/**
 * Interactive artefact and baseline calibration board: the participant clicks any of the
 * eight calibration buttons (1-minute eyes-closed / eyes-open spans with tone, or brief
 * countdown-cued blinks, eye, jaw, head and headband actions stamped at countdown end)
 * and downloads the exact millisecond sequence for preprocessing validation.
 */
export const artefactCheckConfigSchema = z.object({
  /** Seconds counted down before a brief artefact action is executed and stamped. */
  countdown_s: z.number().int().min(1).max(10).default(3),
  /** Duration in seconds of the eyes-closed and eyes-open reference spans. */
  eye_span_s: z.number().int().min(5).max(300).default(60),
  /** Play a short tone when an eyes-closed or eyes-open span finishes. */
  end_tone: z.boolean().default(true),
});
export type ArtefactCheckConfig = z.infer<typeof artefactCheckConfigSchema>;

export const audioConfigSchema = z
  .object({
    ...mediaRefShape,
    volume: z.number().min(0).max(1).default(1),
    start_s: z.number().min(0).default(0),
    end_s: z.number().positive().optional(),
  })
  .refine(hasMediaRef, { message: MEDIA_REF_MESSAGE, path: ["src"] })
  .meta(MEDIA_REF_JSON);
export type AudioConfig = z.infer<typeof audioConfigSchema>;

export const textConfigSchema = z
  .object({
    /** Plain text; blank lines separate paragraphs. */
    body: z.string().min(1).optional(),
    ...mediaRefShape,
    /** The Continue button unlocks after this long. */
    min_s: z.number().min(0).default(0),
  })
  .refine((c) => c.body !== undefined || hasMediaRef(c), {
    message: "either body, src or media_id is required",
    path: ["body"],
  })
  .meta({
    anyOf: [
      { required: ["body"] },
      { required: ["src"] },
      { required: ["media_id"] },
    ],
  });
export type TextConfig = z.infer<typeof textConfigSchema>;

export const questionnaireItemSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9_-]{1,64}$/),
    text: z.string().min(1),
    type: z.enum(["likert", "slider", "choice"]).default("slider"),
    /** Likert: number of points. */
    points: z.number().int().min(2).max(11).default(7),
    /** Likert and slider: the words at either end. */
    anchors: z.tuple([z.string(), z.string()]).optional(),
    /** Slider range. */
    min: z.number().default(0),
    max: z.number().default(100),
    /** Choice: the options, in order. */
    choices: z.array(z.string().min(1)).min(2).optional(),
  })
  .refine((i) => i.type !== "choice" || i.choices !== undefined, {
    message: "a choice item needs choices",
    path: ["choices"],
  })
  .refine((i) => i.max > i.min, {
    message: "max must exceed min",
    path: ["max"],
  });
export type QuestionnaireItem = z.infer<typeof questionnaireItemSchema>;

export const QUESTIONNAIRE_INSTRUMENTS = [
  "sam",
  "vas",
  "nasa_tlx",
  "custom",
] as const;

export const questionnaireConfigSchema = z
  .object({
    /**
     * `sam` (valence, arousal, dominance; 9 points with manikins) and `nasa_tlx` (six
     * 0-100 scales) are fixed instruments; `vas` is 0-100 sliders over `items`;
     * `custom` is `items` of any type.
     */
    instrument: z.enum(QUESTIONNAIRE_INSTRUMENTS),
    /** Optional protocol copy above the items, e.g. "About the clip you just saw". */
    prompt: z.string().min(1).optional(),
    items: z.array(questionnaireItemSchema).min(1).optional(),
  })
  .refine(
    (c) =>
      (c.instrument !== "vas" && c.instrument !== "custom") ||
      c.items !== undefined,
    { message: "vas and custom questionnaires need items", path: ["items"] }
  );
export type QuestionnaireConfig = z.infer<typeof questionnaireConfigSchema>;

export const quizConfigSchema = z
  .object({
    scenes: z
      .array(
        z.object({
          prompt: z.string().min(1),
          choices: z.array(z.string().min(1)).min(2),
          /** Index into `choices`; absent for an opinion question. */
          correct: z.number().int().min(0).optional(),
        })
      )
      .min(1),
    /** Show right/wrong after each answer. */
    feedback: z.boolean().default(false),
  })
  .refine(
    (c) =>
      c.scenes.every(
        (s) => s.correct === undefined || s.correct < s.choices.length
      ),
    {
      message: "correct must index one of the scene's choices",
      path: ["scenes"],
    }
  );
export type QuizConfig = z.infer<typeof quizConfigSchema>;

/** The three SAM dimensions, in the order they are asked. */
export const SAM_DIMENSIONS = ["valence", "arousal", "dominance"] as const;

/** NASA-TLX subscales, in the instrument's order. */
export const NASA_TLX_SCALES = [
  "mental",
  "physical",
  "temporal",
  "performance",
  "effort",
  "frustration",
] as const;

/** The signals a neurofeedback block can train on (backend V4-0009). */
export const NF_SIGNALS = [
  "alpha",
  "theta",
  "smr",
  "beta",
  "theta_beta",
  "alpha_theta",
  "landscape_region",
] as const;

/**
 * The feedbacks that are played rather than watched (V4-0013): the trained signal
 * changes the game's world, the person's hands meet its challenge.
 */
export const NF_GAMES = ["lantern"] as const;

/**
 * What the person watches while they train: the author's video, or one of the built-in
 * animations (V4-0010) - a plane that takes off, two notes that come into tune, the
 * landing page's two ribbons of light drawing together out of their blur - or a game
 * (`NF_GAMES`, V4-0013). Or (`map`, landscape blocks only, Andrea 2026-12-12) the
 * person's map from above with a point gliding where they are.
 */
export const NF_FEEDBACK = [
  "video",
  "plane",
  "tuning",
  "ribbons",
  "map",
  ...NF_GAMES,
] as const;

/** Whether a feedback is a game: played with the hands, scored at the end (V4-0013). */
export function isNfGame(
  feedback: string | undefined
): feedback is (typeof NF_GAMES)[number] {
  return (NF_GAMES as readonly string[]).includes(feedback ?? "");
}

/** The hands' levels a game climbs between rounds (V4-0013). */
export const NF_GAME_MIN_LEVEL = 1;
export const NF_GAME_MAX_LEVEL = 10;

/** Most points a landscape target may hold. */
export const NF_MAX_TARGETS = 3;

/**
 * What a landscape block rewards (V4-0010, amended for Andrea's direction feedback and,
 * 2026-12-12, the navigation potential): being close to the target, heading towards it,
 * a blend of the two that leads with the direction far away and with the closeness
 * near, or heading down the navigation potential, the cheapest way to the target that
 * goes around the map's other holes (`lib/neurofeedback/navigation.ts`). Navigation is
 * what new targets get (`DEFAULT_REWARD`); a stored block without a reward keeps the
 * closeness it was made with.
 */
export const NF_REWARDS = [
  "navigation",
  "closeness",
  "direction",
  "blend",
] as const;

/**
 * The reward a new landscape target gets (the Neurofeedback page, the builder). Since
 * 2026-12-22 it is the only one offered (Andrea: "always heading there, then being
 * there"): navigation blends heading down the potential with the closeness; the others
 * stay for stored blocks.
 */
export const DEFAULT_REWARD = "navigation" as const;

/** The longest step lag offered, in windows (seconds). */
export const MAX_LAG = 8;

/** The spring `K` when a block sets none: every direction of the map pulls alike. */
export const IDENTITY_SPRING: [[number, number], [number, number]] = [
  [1, 0],
  [0, 1],
];

/**
 * Whether `[[a, b], [b', c]]` is a spring the direction reward can use: symmetric
 * (`b = b'`) and positive definite (`a > 0` and `ac - b^2 > 0`), so `K v` never turns a
 * pull towards the target into one away from it.
 */
export function isSpring(k: readonly (readonly number[])[]): boolean {
  if (k.length !== 2 || k.some((row) => row.length !== 2)) return false;
  const [[a, b], [b2, c]] = k;
  if (![a, b, b2, c].every(Number.isFinite)) return false;
  return b === b2 && a > 0 && a * c - b * b > 0;
}

/** The Muse's electrodes, in its own order (`lib/muse/protocol.ts`). */
const NF_CHANNELS = ["TP9", "AF7", "AF8", "TP10"] as const;

/**
 * Live neurofeedback (backend V4-0009): a looped, muted video whose brightness - and, with `clarity`, sharpness - follows a band of the person's EEG
 * against a threshold. Or (V4-0010) the closeness to points of the person's own
 * landscape (`landscape_region`, from the live service), and an animation in place of
 * the video (`feedback`). A baseline at neutral brightness comes first and, by default,
 * sets the threshold; the operator can nudge it from the console.
 *
 * `direction` and `channels` are left out by default and chosen from the signal
 * (`lib/neurofeedback/engine.ts`): theta, beta and theta/beta are trained down, the
 * others up; theta and theta/beta are read at AF7/AF8, the rest at TP9/TP10 (beta and
 * SMR at the forehead are mostly the frontalis muscle). The artefact limits (100 µV,
 * a 0.25 share above 30 Hz) were checked on recorded Muse data (backend V4-0009).
 */
export const neurofeedbackConfigSchema = z
  .object({
    ...mediaRefShape,
    signal: z.enum(NF_SIGNALS).default("alpha"),
    /** The video (the default, which needs `src` or `media_id`) or an animation. */
    feedback: z.enum(NF_FEEDBACK).default("video"),
    /**
     * `landscape_region` only (V4-0010): points of the person's own landscape, in its
     * coordinates, and the map's epoch they were chosen on. The reward is the closeness
     * to the nearest point, 1 on it and 1/2 at `radius`, or (`reward`) the direction the
     * person is heading in, or a blend of the two.
     */
    targets: z
      .object({
        points: z
          .array(z.array(z.number()).length(2))
          .min(1)
          .max(NF_MAX_TARGETS),
        radius: z.number().positive(),
        epoch: z.number().int().min(1),
        /** Where the points came from: a preset of the map, or the person's own clicks. */
        preset: z.enum(["focus", "custom"]).default("custom"),
        /** What is rewarded; closeness, the original reward, when left out. */
        reward: z.enum(NF_REWARDS).default("closeness"),
        /**
         * The direction reward's `K` in `cos(step, K (target - here))`: symmetric
         * positive definite, `[[a, b], [b, c]]`; the identity when left out.
         */
        spring: z
          .tuple([
            z.tuple([z.number().positive(), z.number()]),
            z.tuple([z.number(), z.number().positive()]),
          ])
          .optional(),
        /**
         * The navigation reward's balance: the travel cost is `1 + lambda * depth` in a
         * hole that is not the target's; 0 heads straight (the spring's reward), more
         * goes around wrong holes. `DEFAULT_LAMBDA` when left out.
         */
        lambda: z.number().min(0).max(20).optional(),
        /**
         * The navigation potential's softening (Andrea, 2026-12-22), a share of the
         * map's wider side: 0 is the cheapest way alone, more spreads the ways around a
         * hole over its flank instead of all along its rim (`navigation.ts`).
         * `DEFAULT_TEMPERATURE` (0.08) when left out.
         */
        temperature: z.number().min(0).max(0.25).optional(),
        /**
         * Seconds between the two averaged positions a step is read from (Andrea,
         * 2026-12-22): 1 is the second's own step, more is a steadier, later one.
         * `DIRECTION_LAG` (1) when left out.
         */
        lag: z.number().int().min(1).max(8).optional(),
        /**
         * The direction rewards' integrated picture (Andrea, 2026-12-12): each second
         * the level moves by `gain * (cos - c0)`, `c0` the baseline's mean cosine.
         * `DEFAULT_GAIN` (0.15) when left out.
         */
        gain: z.number().min(0.02).max(1).optional(),
      })
      .refine((t) => t.spring === undefined || isSpring(t.spring), {
        message:
          "spring must be symmetric positive definite: [[a, b], [b, c]] with a > 0 and ac - b² > 0",
        path: ["spring"],
      })
      .optional(),
    direction: z.enum(["up", "down"]).optional(),
    channels: z.array(z.enum(NF_CHANNELS)).min(1).max(4).optional(),
    effect: z.enum(["brightness", "clarity"]).default("brightness"),
    /** Training time after the baseline. */
    duration_s: z.number().int().min(30).max(1800).default(300),
    /** 0 for no baseline, which needs a fixed threshold. */
    baseline_s: z.number().int().min(0).max(180).default(60),
    threshold: z
      .discriminatedUnion("mode", [
        z.object({
          mode: z.literal("baseline"),
          /** Share of the baseline that would have been in target. */
          target_fraction: z.number().min(0.1).max(0.9).default(0.4),
        }),
        z.object({
          mode: z.literal("fixed"),
          /** Relative power (0-1) for a band; the ratio itself for a ratio. */
          value: z.number().positive(),
        }),
        z.object({
          /**
           * V4-0013: the threshold the run's previous neurofeedback block on the same
           * signal (and targets) ended on, nudges included, with no baseline; the
           * run's first such block runs its baseline and sets it as `baseline` does.
           */
          mode: z.literal("carry"),
          target_fraction: z.number().min(0.1).max(0.9).default(0.4),
        }),
      ])
      .default({ mode: "baseline", target_fraction: 0.4 }),
    /**
     * A game's own settings (V4-0013): the hands' level the block starts at, when the
     * run has no level of its own yet; the level then climbs between rounds.
     */
    game: z
      .object({
        start_level: z
          .number()
          .int()
          .min(NF_GAME_MIN_LEVEL)
          .max(NF_GAME_MAX_LEVEL)
          .default(1),
      })
      .optional(),
    window_s: z.union([z.literal(1), z.literal(2)]).default(1),
    smoothing_s: z.number().min(0.25).max(5).default(1),
    /** How long a full swing of the picture takes. */
    ramp_s: z.number().min(1).max(20).default(3),
    /** The picture's brightness fully out of target. */
    min_level: z.number().min(0.2).max(0.9).default(0.4),
    artefact: z
      .object({
        max_ptp_uv: z.number().min(50).max(1000).default(100),
        max_muscle: z.number().min(0.05).max(0.9).default(0.25),
      })
      .default({ max_ptp_uv: 100, max_muscle: 0.25 }),
  })
  .refine((c) => c.feedback !== "video" || hasMediaRef(c), {
    message: MEDIA_REF_MESSAGE,
    path: ["src"],
  })
  .refine((c) => c.baseline_s > 0 || c.threshold.mode === "fixed", {
    message:
      "without a baseline the threshold must be fixed (a carried one needs a baseline for the run's first block)",
    path: ["threshold"],
  })
  .refine((c) => c.feedback !== "map" || c.signal === "landscape_region", {
    message:
      "the map picture shows a place on the landscape: it needs that signal",
    path: ["feedback"],
  })
  .refine((c) => c.game === undefined || isNfGame(c.feedback), {
    message: "game settings belong to a game feedback",
    path: ["game"],
  })
  .refine((c) => (c.signal === "landscape_region") === Boolean(c.targets), {
    message: "a landscape signal needs targets, and only it",
    path: ["targets"],
  })
  .meta({
    allOf: [
      {
        if: {
          properties: { feedback: { not: { const: "video" } } },
          required: ["feedback"],
        },
        else: MEDIA_REF_JSON,
      },
      {
        if: {
          properties: { baseline_s: { const: 0 } },
          required: ["baseline_s"],
        },
        then: {
          properties: {
            threshold: {
              properties: { mode: { const: "fixed" } },
              required: ["mode"],
            },
          },
          required: ["threshold"],
        },
      },
      {
        if: {
          properties: { signal: { const: "landscape_region" } },
          required: ["signal"],
        },
        then: { required: ["targets"] },
        else: { not: { required: ["targets"] } },
      },
      {
        if: {
          properties: { feedback: { enum: [...NF_GAMES] } },
          required: ["feedback"],
        },
        else: { not: { required: ["game"] } },
      },
    ],
  });
export type NeurofeedbackConfig = z.infer<typeof neurofeedbackConfigSchema>;

/** `slug@version` of a published exercise (backend V5-0003): version pinned, semver. */
export const EXERCISE_REF =
  /^[a-z][a-z0-9-]{1,46}[a-z0-9]@\d{1,4}\.\d{1,4}\.\d{1,4}$/;

/**
 * An exercise block (plan V5 B2): a published exercise package, pinned to a version,
 * run in a sandboxed iframe on its own origin. `round_s` bounds the round (the
 * manifest's range wins when they disagree); the level is the person's, kept by the
 * backend, unless `level` fixes one (a study that wants everyone on the same step).
 */
export const exerciseConfigSchema = z.object({
  exercise: z.string().regex(EXERCISE_REF),
  round_s: z.number().min(30).max(900).default(180),
  level: z.number().int().min(1).max(100).optional(),
});
export type ExerciseConfig = z.infer<typeof exerciseConfigSchema>;

/** `{slug, version}` of a config's `exercise`. */
export function exerciseRef(ref: string): { slug: string; version: string } {
  const at = ref.lastIndexOf("@");
  return { slug: ref.slice(0, at), version: ref.slice(at + 1) };
}
