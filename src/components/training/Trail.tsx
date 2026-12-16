"use client";

/**
 * The trail around the picture-book games (Alessio, 2026-12-15: the games of APK 0.2 go
 * in as they are, with their trail): what the APK's launcher was, inside the app.
 *
 * Today's three games, said by the backpack and played in a row from one button; the
 * week's stamp card (a stamp for every day played, a golden one for three different
 * games, the goal four days a week); and the trail, every game a stop with its stage,
 * its level and its best stars there, to play whenever the person likes. Everything is
 * read from the person's rounds (`lib/exercises/rounds.ts`, the launcher's own rules in
 * `lib/exercises/trail.ts`). A game opens over the page in its sandbox, as an exercise
 * block (`exerciseTaskKind`) played on its own: its markers go nowhere, its rounds and
 * its level are kept for the person.
 *
 * The trail shows each game's level and stars, as the launcher did: the games' form is
 * the APK's (this departs from ux.md rule 6, "no level, no score", by that decision).
 */
import { useQueryClient } from "@tanstack/react-query";
import { Klee_One, Zen_Maru_Gothic } from "next/font/google";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { exerciseTaskKind } from "@/components/protocol/kinds/ExerciseTask";
import { EmptyState, ErrorBanner, Skeleton } from "@/components/ui";
import { useErrorMessage } from "@/lib/errorMessage";
import {
  type ExerciseCard,
  LEVELS_QUERY_KEY,
  coverUrl,
  localized,
  useExercises,
} from "@/lib/exercises/catalogue";
import {
  type ExerciseRound,
  ROUNDS_QUERY_KEY,
  useExerciseRounds,
} from "@/lib/exercises/rounds";
import {
  LEVELS,
  PER_DAY,
  WEEK_DAYS,
  type Week,
  levelOf,
  stageOf,
  todayPlan,
  trailOrder,
  weekOf,
  weekStatus,
  weeksBack,
} from "@/lib/exercises/trail";
import { useFocusMode } from "@/lib/focus";
import type { TaskResult } from "@/lib/protocol/types";
import styles from "./Trail.module.css";
import { Buddy, Hills, Stamp, Stars, Tick } from "./TrailArt";

const display = Zen_Maru_Gothic({
  subsets: ["latin", "latin-ext"],
  weight: ["500", "700", "900"],
  variable: "--font-pb-display",
  display: "swap",
});
const hand = Klee_One({
  subsets: ["latin", "latin-ext"],
  weight: "600",
  variable: "--font-pb-hand",
  display: "swap",
});

const Renderer = exerciseTaskKind.Renderer;
/** A game's whole visit (its home, its rounds, its result cards): the manifest's longest. */
const VISIT_S = 600;
/** The stamps' tilt, Monday to Sunday, as the launcher's. */
const TILTS = [-10, 6, 9, -6, 4, -8, 7];

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

interface Open {
  card: ExerciseCard;
  /** Opened from today's button: when it ends, today's next game opens. */
  session: boolean;
  /** Remounts the game for every opening. */
  visit: number;
}

export function Trail() {
  const t = useTranslations("training.trail");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const exercises = useExercises();
  const rounds = useExerciseRounds();
  const [open, setOpen] = useState<Open | null>(null);
  // games played in this visit of the page, before their rounds are read back
  const [playedNow, setPlayedNow] = useState<ReadonlySet<string>>(new Set());
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  useFocusMode(open !== null);

  const stops = trailOrder(
    (exercises.data ?? []).filter((c) => c.base_url !== null)
  );
  const kept = rounds.data ?? [];
  const now = new Date();
  const plan = todayPlan(
    stops.map((c) => c.slug),
    kept,
    now
  );
  const bySlug = new Map(stops.map((c) => [c.slug, c]));
  const nameOf = (card: ExerciseCard) =>
    localized(card.title, locale) || card.slug;

  /** Today's next game still to play, other than `current`. */
  const nextAfter = (current: string | null): ExerciseCard | null => {
    const slug = plan.games.find(
      (g) => g !== current && !plan.done.includes(g) && !playedNow.has(g)
    );
    return slug ? (bySlug.get(slug) ?? null) : null;
  };

  const close = useCallback(() => {
    setOpen(null);
    void queryClient.invalidateQueries({ queryKey: ROUNDS_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: LEVELS_QUERY_KEY });
    window.scrollTo(0, 0);
  }, [queryClient]);

  const onComplete = (result: TaskResult) => {
    if (!open) return;
    const summary = result.summary;
    const slug = open.card.slug;
    if (typeof summary.rounds === "number" && summary.rounds > 0)
      setPlayedNow((s) => new Set(s).add(slug));
    const next =
      open.session && summary.left !== true && summary.after === "done"
        ? nextAfter(slug)
        : null;
    if (next) setOpen({ card: next, session: true, visit: open.visit + 1 });
    else close();
  };

  if (open) {
    const next = open.session ? nextAfter(open.card.slug) : null;
    return (
      <div
        className={styles.gameView}
        role="region"
        aria-label={nameOf(open.card)}
      >
        <Renderer
          key={open.visit}
          config={{
            exercise: `${open.card.slug}@${open.card.version}`,
            round_s: VISIT_S,
          }}
          stepId="trail"
          phase="practice"
          seed={seed + open.visit}
          emit={noEmit}
          onComplete={onComplete}
          reducedMotion={prefersReducedMotion()}
          appearance="light"
          pausable
          nextLabel={next ? t("next", { name: nameOf(next) }) : undefined}
        />
      </div>
    );
  }

  if (exercises.isPending || rounds.isPending)
    return (
      <Skeleton className="mx-auto h-[640px] max-w-[592px] rounded-[28px]" />
    );
  if (exercises.isError)
    return <ErrorBanner message={errorMessage(exercises.error)} />;
  if (stops.length === 0)
    return <EmptyState title={t("empty")} text={t("emptyText")} />;

  const done = plan.done.length;
  const say =
    done >= PER_DAY || (plan.next === null && plan.games.length > 0)
      ? t("say.all")
      : done
        ? t("say.some", { done, n: plan.games.length })
        : t("say.none", { n: plan.games.length });
  const week = weekOf(kept, now);
  const back = weeksBack(kept, now);
  const first = plan.next ? bySlug.get(plan.next) : undefined;

  return (
    <div className={`${styles.page} ${display.variable} ${hand.variable}`}>
      <header className={styles.top}>
        <Hills className={styles.hills} />
        <div className={styles.sign}>
          <h2>{t("sign")}</h2>
        </div>
      </header>

      <div className={styles.say}>
        <Buddy className={styles.buddy} />
        <p className={styles.bubble} aria-live="polite">
          {say}
        </p>
      </div>
      <ul className={styles.today} aria-label={t("todayLabel")}>
        {plan.games.map((slug) => {
          const card = bySlug.get(slug);
          if (!card) return null;
          const played = plan.done.includes(slug);
          return (
            <li key={slug} className={played ? styles.done : undefined}>
              <Cover card={card} />
              <span className={styles.todayName}>{nameOf(card)}</span>
              <Tick className={styles.tick} />
              {played && <span className={styles.sr}>{t("doneSr")}</span>}
            </li>
          );
        })}
      </ul>

      <WeekCard week={week} back={back} rounds={kept} now={now} />

      <h2 className={styles.head2}>{t("path.title")}</h2>
      <p style={{ marginTop: -14 }}>{t("path.intro")}</p>
      <TrailStops
        stops={stops}
        rounds={kept}
        nameOf={nameOf}
        onOpen={(card) => setOpen({ card, session: false, visit: Date.now() })}
      />
      <p className={styles.small}>{t("path.saved")}</p>

      {first && (
        <div className={styles.startbar}>
          <button
            type="button"
            className={styles.btn}
            onClick={() =>
              setOpen({ card: first, session: true, visit: Date.now() })
            }
          >
            {done ? t("continue") : t("start")}
          </button>
        </div>
      )}
    </div>
  );
}

function noEmit() {
  return undefined;
}

function Cover({ card }: { card: ExerciseCard }) {
  const src = coverUrl(card);
  if (!src) return <span className={styles.spot} aria-hidden="true" />;
  return (
    // The game's own medallion from the APK's trail; decorative: its name is beside it.
    // eslint-disable-next-line @next/next/no-img-element -- a file of the exercise's package, on its own origin
    <img className={styles.spot} src={src} alt="" decoding="async" />
  );
}

function TrailStops({
  stops,
  rounds,
  nameOf,
  onOpen,
}: {
  stops: ExerciseCard[];
  rounds: readonly ExerciseRound[];
  nameOf: (card: ExerciseCard) => string;
  onOpen: (card: ExerciseCard) => void;
}) {
  const t = useTranslations("training.trail");
  const box = useRef<HTMLDivElement>(null);
  const [path, setPath] = useState<{ d: string; w: number; h: number } | null>(
    null
  );

  // the dotted path from one stop's medallion to the next, redrawn when the box changes
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const draw = () => {
      const b = el.getBoundingClientRect();
      const pts = Array.from(
        el.querySelectorAll<HTMLElement>(`.${styles.stop} .${styles.spot}`)
      ).map((s) => {
        const r = s.getBoundingClientRect();
        return [r.left + r.width / 2 - b.left, r.top + r.height / 2 - b.top];
      });
      let d = "";
      pts.forEach((p, i) => {
        if (!i) {
          d = `M${p[0]} ${p[1]}`;
          return;
        }
        const q = pts[i - 1];
        const mid = (q[1] + p[1]) / 2;
        d += `C${q[0]} ${mid} ${p[0]} ${mid} ${p[0]} ${p[1]}`;
      });
      setPath({ d, w: b.width, h: b.height });
    };
    draw();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(draw);
    observer.observe(el);
    void document.fonts?.ready.then(draw);
    return () => observer.disconnect();
  }, [stops.length]);

  return (
    <div className={styles.trailBox} ref={box}>
      {path && (
        <svg
          className={styles.path}
          viewBox={`0 0 ${path.w} ${path.h}`}
          aria-hidden="true"
        >
          <path
            d={path.d}
            fill="none"
            stroke="#C9A66B"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray="1 16"
          />
        </svg>
      )}
      <ol className={styles.trail}>
        {stops.map((card) => {
          const lv = levelOf(rounds, card.slug);
          const stage = stageOf(card.slug);
          return (
            <li key={card.slug}>
              <button
                type="button"
                className={styles.stop}
                onClick={() => onOpen(card)}
              >
                <Cover card={card} />
                <span className={styles.words}>
                  {stage !== null && (
                    <span className={styles.where}>
                      {t(`path.stage${stage}` as "path.stage1")}
                    </span>
                  )}
                  <span className={styles.name}>{nameOf(card)}</span>
                  <span className={styles.level}>
                    {t("path.level", { level: lv.level, levels: LEVELS })}
                  </span>
                  <span className={styles.stars}>
                    <Stars n={lv.stars} />
                    <span className={styles.sr}>
                      {t("path.stars", { stars: lv.stars })}
                    </span>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function WeekCard({
  week,
  back,
  rounds,
  now,
}: {
  week: Week;
  back: number;
  rounds: readonly ExerciseRound[];
  now: Date;
}) {
  const t = useTranslations("training.trail.week");
  const locale = useLocale();
  const [wantPast, setShowPast] = useState(false);
  const showPast = wantPast && back > 0;
  const status = weekStatus(week);
  let line: string;
  if (status.kind === "none") line = t("none", { goal: WEEK_DAYS });
  else if (status.kind === "reached")
    line = t("reached", { days: status.days, goal: WEEK_DAYS });
  else {
    line = t("some", { days: status.days, goal: WEEK_DAYS });
    if (status.missing !== null)
      line += ` ${t("missing", { n: status.missing })}`;
  }
  const short = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
  });
  return (
    <div className={styles.tessera}>
      <h2 className={styles.head2}>{t("title")}</h2>
      <WeekRow week={week} />
      <p>{line}</p>
      <p className={styles.small}>{t("explain", { n: PER_DAY })}</p>
      {back > 0 && (
        <button
          type="button"
          className={`${styles.btn} ${styles.quiet}`}
          aria-expanded={showPast}
          onClick={() => setShowPast((v) => !v)}
        >
          {showPast ? t("hidePast") : t("showPast")}
        </button>
      )}
      {showPast && (
        <div className={styles.past}>
          {Array.from({ length: back }, (_, k) => {
            const past = weekOf(rounds, now, k + 1);
            const sunday = new Date(past.monday);
            sunday.setDate(sunday.getDate() + 6);
            return (
              <div key={k} className={styles.pw}>
                <p className={styles.when}>
                  {t("pastWhen", {
                    from: short.format(past.monday),
                    to: short.format(sunday),
                    days: past.played,
                  })}
                </p>
                <WeekRow week={past} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function WeekRow({ week }: { week: Week }) {
  const t = useTranslations("training.trail.week");
  const locale = useLocale();
  const dayName = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const names = week.days.map((_, i) => {
    const d = new Date(week.monday);
    d.setDate(d.getDate() + i);
    return dayName.format(d).replace(/\.$/, "");
  });
  const said = week.days.flatMap((d, i) =>
    d.played ? [d.gold ? t("gold", { day: names[i] }) : names[i]] : []
  );
  return (
    <div
      className={styles.week}
      role="img"
      aria-label={
        said.length ? t("stamps", { days: said.join(", ") }) : t("noStamps")
      }
    >
      {week.days.map((d, i) => (
        <div
          key={i}
          className={`${styles.day} ${i === week.today ? styles.isToday : ""}`}
        >
          <Stamp
            kind={d.played ? (d.gold ? "gold" : "ink") : "empty"}
            rotate={TILTS[i]}
            strong={i === week.today}
          />
          <span>{i === week.today ? t("today") : names[i]}</span>
        </div>
      ))}
    </div>
  );
}
