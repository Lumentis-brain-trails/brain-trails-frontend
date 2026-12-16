"use client";

/**
 * One exercise, played on its own (plan V5 C3): what it is, one button to start, the
 * round, a short well done.
 *
 * Until M1 brings sessions without a headband (capture `none`) there is no session to
 * start for a lone exercise, so this is a practice round: the exercise block's own
 * renderer (`exerciseTaskKind`) runs outside a protocol run, its markers go nowhere,
 * and the level the round ends on is kept for the person as in any run. A program's
 * slot opens here too, with its pinned version (`?v=`) and, when the carer set one, the
 * level it starts at (`?level=`). M1/M2 replace this with today's session in one tap.
 *
 * The calm path's rules (ux.md): one main button, at the bottom, full width and large;
 * nothing moves on before the person; no numbers, no levels in their view.
 */
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { exerciseTaskKind } from "@/components/protocol/kinds/ExerciseTask";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Skeleton,
  buttonClass,
} from "@/components/ui";
import { api } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { type ExerciseCard, localized } from "@/lib/exercises/catalogue";
import type { TaskResult } from "@/lib/protocol/types";
import { useFocusMode } from "@/lib/focus";
import { useTheme } from "@/lib/theme";
import { BIG_BUTTON } from "./calm";

type Phase = "ready" | "playing" | "done";

const Renderer = exerciseTaskKind.Renderer;
/** A practice round's length; the manifest's own range wins when they disagree. */
const ROUND_S = 180;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

export function ExercisePlay({
  slug,
  version,
  level,
  backHref,
}: {
  slug: string;
  /** The version a program pinned; the latest published one when absent. */
  version?: string | null;
  /** A carer's starting level; the person's own when absent. */
  level?: number | null;
  /** Where Back and Done lead: the home of the shell the person is in. */
  backHref: string;
}) {
  const t = useTranslations("training.play");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [phase, setPhase] = useState<Phase>("ready");
  const [round, setRound] = useState(0);
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  // Training without a headband plays on the app's own ground: paper in light, black in
  // dark. The exercise draws its scene to match (DESIGN.md, "The stage").
  const appearance = useTheme();
  useFocusMode(phase === "playing");

  const detail = useQuery({
    queryKey: ["exercises", slug, version ?? "latest"],
    queryFn: () =>
      api.get<ExerciseCard>(
        version ? `exercises/${slug}/${version}` : `exercises/${slug}`
      ),
    staleTime: 5 * 60_000,
    retry: false,
  });
  // a round that ended is a "well done"; one the person left goes back to the start
  const onComplete = useCallback(
    (result: TaskResult) =>
      setPhase(result.summary.left === true ? "ready" : "done"),
    []
  );
  const noEmit = useCallback(() => undefined, []);

  if (detail.isPending)
    return (
      <Shell>
        <Skeleton className="h-64" />
      </Shell>
    );
  if (detail.isError)
    return (
      <Shell>
        <ErrorBanner message={errorMessage(detail.error)} />
        <Link href={backHref} className={buttonClass("secondary", "lg")}>
          {t("back")}
        </Link>
      </Shell>
    );

  const exercise = detail.data;
  const title = localized(exercise.title, locale) || exercise.slug;

  if (phase === "playing")
    return (
      <div
        className={`fixed inset-0 z-50 ${appearance === "light" ? "bg-[#F4EEE3]" : "bg-black"}`}
        role="region"
        aria-label={title}
      >
        <Renderer
          key={round}
          config={{
            exercise: `${exercise.slug}@${exercise.version}`,
            round_s: ROUND_S,
            ...(level ? { level } : {}),
          }}
          stepId="practice"
          phase="practice"
          seed={seed + round}
          emit={noEmit}
          onComplete={onComplete}
          reducedMotion={prefersReducedMotion()}
          appearance={appearance}
          pausable
        />
      </div>
    );

  if (phase === "done")
    return (
      <Shell>
        <Card className="p-8">
          <EmptyState title={t("doneTitle")} text={t("doneText")} />
        </Card>
        <Link href={backHref} className={BIG_BUTTON}>
          {t("done")}
        </Link>
        <Button
          variant="ghost"
          size="lg"
          onClick={() => {
            setRound((r) => r + 1);
            setPhase("playing");
          }}
        >
          {t("again")}
        </Button>
      </Shell>
    );

  const summary = localized(exercise.summary, locale);
  return (
    <Shell>
      <Link
        href={backHref}
        className="self-start text-[18px] text-ink-2 hover:text-ink"
      >
        {t("back")}
      </Link>
      <Card className="p-8">
        <h1 className="type-title text-[28px]">{title}</h1>
        {summary && <p className="mt-3 text-[20px] text-ink-2">{summary}</p>}
        <p className="mt-6 text-[18px] text-ink-3">{t("calm")}</p>
      </Card>
      {exercise.base_url ? (
        <Button className={BIG_BUTTON} onClick={() => setPhase("playing")}>
          {t("start")}
        </Button>
      ) : (
        <p className="text-[18px] text-ink-2">{t("notHere")}</p>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 py-10">
      {children}
    </main>
  );
}
