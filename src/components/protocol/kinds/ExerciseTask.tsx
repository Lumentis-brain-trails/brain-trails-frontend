"use client";

/**
 * An exercise block (plan V5 B2, backend V5-0003): a published exercise package, pinned
 * to `slug@version`, mounted in a sandboxed iframe on its own origin.
 *
 * The iframe gets `sandbox="allow-scripts"` and nothing else: no same-origin, so it
 * cannot read the app's cookie or storage, no forms, no popups, no top navigation. It
 * talks to the host only by `postMessage`, through `ExerciseSession`, which stamps its
 * events on the runner's clock. The level the round ends on is kept for the person
 * (`PUT /me/exercise-levels/{slug}`) unless the block fixes one.
 *
 * Without `allow-same-origin` the browser gives the frame's document an opaque origin,
 * whatever URL it was loaded from: its messages arrive with `origin === "null"`, and a
 * message for it is delivered only when addressed to `"*"`. So a message is the
 * exercise's when its `source` is the frame's own window and its origin is the
 * sandbox's; and what the host sends (the round's settings, pause, resume) holds
 * nothing another page could not be told.
 */

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { api } from "@/lib/api";
import { type ExerciseDetail, ExerciseSession } from "@/lib/exercises/host";
import { envelope } from "@/lib/exercises/protocol";
import {
  type ExerciseConfig,
  exerciseConfigSchema,
  exerciseRef,
} from "@/lib/protocol/blocks";
import type { TaskContext, TaskKind } from "@/lib/protocol/types";
import { Stage, useFinish, useLatest } from "./shared";

/** The origin every message of a frame sandboxed without `allow-same-origin` carries. */
const SANDBOX_ORIGIN = "null";

/** Past the round's end by this much with no `end`, the host stops waiting. */
const GRACE_S = 30;
/**
 * Before the round starts the person is taught (instruction, demonstration, practice)
 * at their own pace; the host waits this long for `round_start` before it gives up.
 */
const TEACH_S = 600;

type Phase = "loading" | "running" | "unavailable" | "incompatible" | "failed";

function ExerciseRenderer(ctx: TaskContext<ExerciseConfig>) {
  const t = useTranslations("kinds.exercise");
  const locale = useLocale();
  const { exercise, round_s, level: fixedLevel } = ctx.config;
  const { slug, version } = exerciseRef(exercise);
  const finish = useFinish(ctx, "exercise");
  const emit = useLatest(ctx.emit);
  const frame = useRef<HTMLIFrameElement>(null);
  const [detail, setDetail] = useState<ExerciseDetail | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");

  useEffect(() => {
    let cancelled = false;
    api
      .get<ExerciseDetail>(`exercises/${slug}/${version}`)
      .then((d) => {
        if (cancelled) return;
        setDetail(d);
        setPhase(d.base_url ? "running" : "unavailable");
      })
      .catch(() => !cancelled && setPhase("failed"));
    return () => {
      cancelled = true;
    };
  }, [slug, version]);

  useEffect(() => {
    if (phase !== "running" || !detail?.base_url) return;
    const seconds = Math.min(
      detail.manifest.round.max_s,
      Math.max(detail.manifest.round.min_s, round_s)
    );
    const session = new ExerciseSession(detail, {
      seconds,
      level: fixedLevel ?? detail.level,
      seed: ctx.seed,
      locale,
      reducedMotion: ctx.reducedMotion,
      appearance: ctx.appearance ?? "dark",
    });
    let deadline = 0;
    const waitFor = (s: number, why: string) => {
      window.clearTimeout(deadline);
      deadline = window.setTimeout(
        () => finish({ exercise, timed_out: why, ...session.counts }),
        s * 1000
      );
    };
    const onMessage = (event: MessageEvent) => {
      if (
        event.source !== frame.current?.contentWindow ||
        event.origin !== SANDBOX_ORIGIN
      )
        return;
      for (const effect of session.receive(event.data)) {
        if (effect.kind === "send") {
          // "*": the only address an opaque origin answers to (see the header)
          frame.current?.contentWindow?.postMessage(
            envelope(effect.message),
            "*"
          );
        } else if (effect.kind === "marker") {
          emit.current(effect.draft, effect.atHostMs);
        } else if (effect.kind === "round_start") {
          waitFor(seconds + GRACE_S, "round");
        } else if (effect.kind === "incompatible") {
          setPhase("incompatible");
        } else if (effect.kind === "end") {
          if (fixedLevel === undefined) {
            void api
              .put(`me/exercise-levels/${slug}`, { level: effect.level })
              .catch(() => undefined); // the next round starts from the stored level
          }
          finish({ exercise, ...effect.summary, level: effect.level });
        }
      }
    };
    window.addEventListener("message", onMessage);
    waitFor(TEACH_S + seconds + GRACE_S, "teaching");
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(deadline);
    };
  }, [
    phase,
    detail,
    round_s,
    fixedLevel,
    ctx.seed,
    ctx.reducedMotion,
    ctx.appearance,
    locale,
    emit,
    finish,
    exercise,
    slug,
  ]);

  if (phase === "running" && detail?.base_url) {
    return (
      <iframe
        ref={frame}
        title={t("frame")}
        src={new URL(detail.entry, detail.base_url).toString()}
        sandbox="allow-scripts"
        allow="autoplay"
        referrerPolicy="no-referrer"
        className={`h-full w-full border-0 ${
          (ctx.appearance ?? "dark") === "light" ? "bg-[#F4EEE3]" : "bg-black"
        }`}
      />
    );
  }
  return (
    <Stage>
      <div className="flex flex-col items-center gap-6 text-center">
        <p className="text-lg">{t(phase === "running" ? "loading" : phase)}</p>
        {phase !== "loading" && phase !== "running" && (
          <Button onClick={() => finish({ exercise, unavailable: phase })}>
            {t("skip")}
          </Button>
        )}
      </div>
    </Stage>
  );
}

export const exerciseTaskKind: TaskKind<ExerciseConfig> = {
  name: "exercise",
  configSchema: exerciseConfigSchema,
  Renderer: ExerciseRenderer,
};
