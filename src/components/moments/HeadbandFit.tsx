"use client";

/**
 * Where the headband touches: Frank wearing it, seen as in a mirror, with its four points
 * named and marked (board Web-Fascia). A point is told by its sign, not by its colour: a
 * tick when it touches, an exclamation mark when it does not, empty while it is listened
 * to. What to do about it is said by whoever shows this, one point at a time (`useFit`).
 */
import { useTranslations } from "next-intl";
import { useId } from "react";
import { ShapeTree } from "@/components/cast/ShapeTree";
import { FRANK_FRONT } from "@/components/cast/shapes/frank";
import { EEG_CHANNELS, type EegChannel } from "@/lib/muse/protocol";
import type { QualityLevel } from "@/lib/muse/quality";
import { pointToFix } from "@/lib/restContact";

type Quality = Record<EegChannel, { level: QualityLevel }>;

/** The picture's own paper and ink, the same in every moment of the day. */
const GROUND = "var(--g-tone-leaf)";
const INK = "var(--g-paper-ink)";
/** Each point on the picture (504 x 425), and where the line to its name ends. */
const POINT: Record<
  EegChannel,
  { at: [number, number]; to: [number, number] }
> = {
  AF7: { at: [199.6, 135.2], to: [92, 58] },
  AF8: { at: [304.4, 135.2], to: [412, 58] },
  TP9: { at: [122, 221.8], to: [70, 350] },
  TP10: { at: [382, 221.8], to: [434, 350] },
};
const NAME_AT: Record<EegChannel, string> = {
  AF7: "top-2 left-2",
  AF8: "top-2 right-2",
  TP9: "bottom-2 left-2",
  TP10: "right-2 bottom-2",
};

/** What the person can do now, in one sentence. */
export function useFit(quality: Quality): string {
  const t = useTranslations("app.band");
  const fix = pointToFix(quality);
  if (!fix) return t("contactGood");
  if (fix.level === "unknown") return t("listening");
  if (fix.level === "noisy")
    return t(fix.channel.startsWith("AF") ? "still.forehead" : "still.ear");
  return t(`fix.${fix.channel}`);
}

export function HeadbandFit({ quality }: { quality: Quality }) {
  const t = useTranslations("app.band");
  const id = `h${useId().replace(/\W/g, "")}`;
  const state = (channel: EegChannel) => {
    const { level } = quality[channel];
    return level === "good" ? "on" : level === "unknown" ? "waiting" : "off";
  };
  return (
    <div
      role="img"
      aria-label={t("picture", {
        points: EEG_CHANNELS.map((c) =>
          t(`point.${state(c)}`, { place: t(`place.${c}`) })
        ).join(", "),
      })}
      className="relative mx-auto w-full max-w-[504px] overflow-hidden rounded-[26px]"
      style={{ background: GROUND, color: INK }}
    >
      <svg viewBox="0 0 504 425" className="block h-auto w-full" aria-hidden>
        <g transform="translate(24 -6.2) scale(2.28) translate(100 100) scale(1.2) translate(0 155)">
          <ShapeTree shapes={FRANK_FRONT} id={id} />
        </g>
        {EEG_CHANNELS.map((channel) => {
          const {
            at: [x, y],
            to,
          } = POINT[channel];
          const now = state(channel);
          return (
            <g key={channel} data-point={channel} data-state={now}>
              <path
                d={`M${x} ${y} L${to[0]} ${to[1]}`}
                stroke={INK}
                strokeWidth="2.5"
              />
              <circle
                cx={x}
                cy={y}
                r="15"
                fill={
                  now === "on"
                    ? "var(--p-blue)"
                    : now === "off"
                      ? "var(--g-tone-sun)"
                      : "var(--p-white)"
                }
                stroke={INK}
                strokeWidth="3"
              />
              {now !== "waiting" && (
                <path
                  d={
                    now === "on"
                      ? `M${x - 6} ${y} l5 5 l8 -10`
                      : `M${x} ${y - 7} v7 M${x} ${y + 6} v.5`
                  }
                  fill="none"
                  stroke={INK}
                  strokeWidth="3.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </g>
          );
        })}
      </svg>
      {EEG_CHANNELS.map((channel) => (
        <span
          key={channel}
          aria-hidden
          className={`g-small absolute rounded-full px-1.5 font-bold whitespace-nowrap ${NAME_AT[channel]}`}
          // on the picture's own ground: at the largest text a name reaches the shoulders
          style={{ background: GROUND, color: INK }}
        >
          {t(`short.${channel}`)}
        </span>
      ))}
    </div>
  );
}
