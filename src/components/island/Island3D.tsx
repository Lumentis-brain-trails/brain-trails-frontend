"use client";

/**
 * The island on the page: the 3D one where the browser can, the flat one where it cannot.
 *
 * `three` arrives with `./scene` and only here. The picture is never the only way to
 * anything: it turns by drag and by the two buttons, and every place is named, and found,
 * in the list beside it.
 */
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { GlassIcon } from "@/components/glass";
import { type Island, beads as beadsOf, terrainOf } from "@/lib/island";
import { FlatIsland } from "./FlatIsland";
import type { IslandView } from "./scene";
import styles from "./island.module.css";

const TURN = Math.PI / 4;

/** Nothing moves when the system, or the person in the app, asked for that. */
function wantsStill(el: Element): boolean {
  return (
    el.closest('[data-motion="off"]') !== null ||
    (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)
  );
}
/** The room is in the night: the scope's own moment, else the document's. */
function isEvening(el: Element): boolean {
  const scene =
    el.closest<HTMLElement>('[data-skin="glass"][data-scene]')?.dataset.scene ??
    document.documentElement.dataset.scene;
  return scene
    ? scene === "night"
    : document.documentElement.dataset.theme === "dark";
}

export function Island3D({
  island,
  trail,
  selected,
  label,
  flat = false,
}: {
  island: Island;
  /** The last session's windows on the map; drawn as a path when there is one. */
  trail?: { x: readonly number[]; y: readonly number[] } | null;
  /** The id of the place the flag stands on. */
  selected: string | null;
  label: string;
  /** Draw the flat one even where 3D would work. */
  flat?: boolean;
}) {
  const t = useTranslations("island");
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<IslandView | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "flat">("loading");
  const terrain = useMemo(() => terrainOf(island), [island]);
  const beads = useMemo(
    () => (trail ? beadsOf(terrain, trail) : []),
    [terrain, trail]
  );
  const spot = selected ? (terrain.spots[selected] ?? null) : null;
  const latestSpot = useRef(spot);
  useEffect(() => {
    latestSpot.current = spot;
    view.current?.show(spot);
  }, [spot]);

  useEffect(() => {
    const el = canvas.current;
    if (!el || flat) return;
    let gone = false;
    let made: IslandView | null = null;
    const watch: { disconnect(): void }[] = [];
    void import("./scene")
      .then(({ createIslandView }) => {
        if (gone) return;
        made = createIslandView(el, {
          terrain,
          beads,
          evening: isEvening(el),
          moving: !wantsStill(el),
        });
        const drawn = made;
        view.current = drawn;
        drawn.resize(el.clientWidth, el.clientHeight);
        drawn.show(latestSpot.current);
        const size = new ResizeObserver(() =>
          drawn.resize(el.clientWidth, el.clientHeight)
        );
        size.observe(el);
        let seen = true;
        const rest = () => drawn.pause(!seen || document.hidden);
        const sight = new IntersectionObserver(([entry]) => {
          seen = entry.isIntersecting;
          rest();
        });
        sight.observe(el);
        document.addEventListener("visibilitychange", rest);
        watch.push(size, sight, {
          disconnect: () =>
            document.removeEventListener("visibilitychange", rest),
        });
        setState("ready");
      })
      // no WebGL, or the file did not arrive: the flat one says the same things
      .catch(() => !gone && setState("flat"));
    return () => {
      gone = true;
      watch.forEach((w) => w.disconnect());
      made?.dispose();
      view.current = null;
    };
  }, [terrain, beads, flat]);

  const isFlat = flat || state === "flat";
  const held = useRef<number | null>(null);
  return (
    <div className={styles.stage}>
      <div className={styles.picture}>
        {isFlat ? (
          <FlatIsland
            island={island}
            terrain={terrain}
            selected={selected}
            beads={beads}
            label={label}
          />
        ) : (
          <canvas
            // a canvas that has held one drawing cannot start another after a dispose
            key={`${island.epoch}-${island.version}`}
            ref={canvas}
            role="img"
            aria-label={label}
            className={styles.canvas}
            data-ready={state === "ready" || undefined}
            onPointerDown={(e) => {
              held.current = e.clientX;
              e.currentTarget.setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (held.current === null) return;
              view.current?.drag((held.current - e.clientX) * 0.009);
              held.current = e.clientX;
            }}
            onPointerUp={() => (held.current = null)}
            onPointerCancel={() => (held.current = null)}
          />
        )}
        {!isFlat && state === "loading" && (
          <p className={`g-small ${styles.loading}`}>{t("loading")}</p>
        )}
      </div>
      {!isFlat && (
        <div className={styles.turn} role="group" aria-label={t("turn.label")}>
          {(["left", "right"] as const).map((side) => (
            <button
              key={side}
              type="button"
              aria-label={t(`turn.${side}`)}
              className={`g-panel g-pill pressable ${styles.arrow}`}
              data-tone="strong"
              onClick={() => view.current?.turn(side === "left" ? -TURN : TURN)}
            >
              {side === "left" && <GlassIcon name="back" size={26} />}
              {t("turn.short")}
              {side === "right" && <GlassIcon name="next" size={26} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
