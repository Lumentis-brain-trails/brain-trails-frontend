/**
 * Somebody of the cast says something. One line at a time, and never a number.
 *
 * `Saying` is the whole figure beside a speech balloon, as in a picture book; `Speech`
 * their face on a disc beside their words, for the small places; `Voice` the words on a
 * panel under whoever stands above it.
 */
import { Character, Portrait } from "@/components/cast/Character";
import type { Mood, Pose } from "@/components/cast/figure";
import { NAME, type Who } from "@/components/cast/shapes";
import { cn } from "@/components/ui";
import { Panel } from "./Panel";

/**
 * The figure, whole, and what they say in a balloon beside them: white by day, with an
 * inked outline and a tail that points at whoever is speaking. It is drawn unlike the
 * panels on purpose: a panel holds what the app shows, the balloon what somebody says.
 * `side` is where the figure stands. A long sentence is said in the smaller of the
 * room's sizes (`small`), so the balloon stays beside the figure and not above it.
 *
 * The same piece as the phone app's `Saying`.
 */
export function Saying({
  who,
  pose = "wave",
  size = 180,
  side = "right",
  small = false,
  children,
}: {
  who: Who;
  pose?: Pose;
  size?: number;
  side?: "left" | "right";
  small?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="g-saying" data-side={side}>
      <div className="g-balloon">
        <p className={cn(small ? "g-small" : "g-body", "m-0")}>
          {/* who is speaking, for whoever listens instead of looking */}
          <span className="sr-only">{`${NAME[who]}: `}</span>
          {children}
        </p>
        {/* the tail: filled over the outline where it leaves the balloon */}
        <svg aria-hidden className="g-balloon-tail" viewBox="0 0 30 30">
          <path
            className="g-tail-fill"
            d="M0 3 C10 5 19 2 28 0 C22 9 14 17 0 20 Z"
          />
          <path
            className="g-tail-line"
            d="M3 3.4 C12 5 20 2.4 28 0 C22 9 14 17 3 19.6"
          />
        </svg>
      </div>
      <div className="g-saying-figure">
        <Character who={who} pose={pose} size={size} />
      </div>
    </div>
  );
}

/** A face and its bubble, side by side. */
export function Speech({
  who,
  mood = "talking",
  headband,
  size = 66,
  children,
}: {
  who: Who;
  mood?: Mood;
  headband?: boolean;
  size?: number;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className="g-speech-face flex-none rounded-full bg-white p-[3px]"
        style={{ lineHeight: 0 }}
      >
        <Portrait who={who} mood={mood} size={size} headband={headband} />
      </span>
      <Panel
        tone="strong"
        pad={false}
        className="min-w-0 flex-1 rounded-[22px] px-4 py-3"
      >
        <b className="g-who">{NAME[who]}</b>
        <p className="g-body m-0">{children}</p>
      </Panel>
    </div>
  );
}

/**
 * The same words on a panel of their own, for when the person stands above it. `title`
 * is the moment's, `action` what goes under the words (hear it again).
 */
export function Voice({
  who,
  title,
  action,
  children,
}: {
  who: Who;
  title?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Panel tone="strong">
      {title && <h1 className="g-title m-0 mb-2.5">{title}</h1>}
      <b className="g-who mb-1">{NAME[who]}</b>
      <p className="g-body m-0">{children}</p>
      {action && <div className="mt-3.5 flex">{action}</div>}
    </Panel>
  );
}

/** A message in a thread with the clinic; `mine` sits on the right, on cream. */
export function Message({
  mine = false,
  by,
  children,
}: {
  mine?: boolean;
  /** Who wrote it and when, already in words. */
  by: string;
  children: React.ReactNode;
}) {
  return (
    <Panel
      as="article"
      tone={mine ? "cream" : "strong"}
      className={
        mine
          ? "max-w-[85%] self-end rounded-br-lg"
          : "max-w-[85%] self-start rounded-bl-lg"
      }
    >
      <p className="g-body m-0">{children}</p>
      <span className="g-who mt-1.5">{by}</span>
    </Panel>
  );
}
