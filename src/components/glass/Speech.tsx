/** Somebody of the cast says something. One line at a time, and never a number. */
import type { Mood } from "@/components/cast/figure";
import { NAME, type Who } from "@/components/cast/shapes";
import { Portrait } from "@/components/cast/Character";
import { Panel } from "./Panel";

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
