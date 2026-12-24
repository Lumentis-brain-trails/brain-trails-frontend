"use client";

/**
 * A moment around a game (plan V6, guide 02 §3): somebody of the cast, one message, and
 * what the person can do. Before a game, between two, at the end, on the day they stop
 * early. Never inside a game, never over by itself: the person ends it.
 */
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Character } from "@/components/cast/Character";
import type { Pose } from "@/components/cast/figure";
import { NAME, WHO, type Who } from "@/components/cast/shapes";
import {
  type Line,
  type Moment as MomentName,
  pick,
} from "@/components/cast/voice";
import { Foot, ListenPill, Panel, Screen, Speech } from "@/components/glass";
import { useCompanion } from "@/lib/me";
import { useStoryJoined } from "@/lib/story";
import { useVoice } from "@/lib/voices";

/** How the person of the cast stands at each moment. */
const POSE: Partial<Record<MomentName, Pose>> = {
  before: "explain",
  between: "rest",
  done: "celebrate",
  enough: "wave",
  week_done: "celebrate",
  rest_day: "rest",
  check: "explain",
};

/**
 * Who speaks at a moment of today, and what; fixed for as long as the screen lives. In
 * the story the friends take their turns (between the games, at the end, on days of
 * rest) only once the trail has reached them; without a story, all the others do.
 */
export function useLine(moment: MomentName): Line {
  const companion = useCompanion();
  const [now] = useState(() => new Date());
  const joined = useStoryJoined();
  return pick(
    moment,
    now,
    companion,
    joined ? WHO.filter((who) => joined.includes(who)) : undefined
  );
}

/** Hear a line of the cast; nothing at all while it has no recorded file. */
export function Listen({ line }: { line: Line["key"] }) {
  const voice = useVoice(line);
  if (!voice) return null;
  return <ListenPill onClick={voice.toggle} playing={voice.playing} />;
}

/**
 * A screen's one message. It takes the focus when its screen appears, so a screen reader
 * says the new screen, and a key still held from the game presses no button.
 */
export function FocusTitle({
  small = false,
  children,
}: {
  /** The size of a heading: beside a figure, where a title has little width. */
  small?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <h1
      ref={ref}
      tabIndex={-1}
      className={small ? "g-heading m-0" : "g-title m-0"}
      // not a control: it holds the focus without the ring drawn around one
      style={{ outline: "none" }}
    >
      {children}
    </h1>
  );
}

export function Moment({
  moment,
  line,
  who,
  speech,
  headband,
  pose,
  picture,
  above,
  title,
  text,
  extra,
  children,
}: {
  moment: MomentName;
  /** Whose line, when the moment is not the companion's to open (a game's own host). */
  line?: Line;
  /** Somebody who stands there and says nothing of the cast's lines: the words are `text`. */
  who?: Who;
  /**
   * Words that are not one of the cast's lines, and who says them: the story's own
   * sentence for this moment (why the next game is on the walk).
   */
  speech?: { who: Who; text: string };
  headband?: boolean;
  pose?: Pose;
  /** Instead of the figure: Frank with the headband's points named. */
  picture?: React.ReactNode;
  /** Above the figure: the session's coins. */
  above?: React.ReactNode;
  title: React.ReactNode;
  text?: React.ReactNode;
  /** Under the message: the stamp, the week, a notice. */
  extra?: React.ReactNode;
  /** The buttons, held above the bottom edge. */
  children: React.ReactNode;
}) {
  const t = useTranslations("cast");
  const turn = useLine(moment);
  const said = who || speech ? null : (line ?? turn);
  // whoever speaks is the one who stands there
  const person = who ?? speech?.who ?? said!.who;
  return (
    <Screen horizon={430} sun={{ x: 0.78, y: 0.24, r: 56 }}>
      {above}
      {picture ?? (
        <div className="g-moment-figure flex justify-center">
          <Character
            who={person}
            pose={pose ?? POSE[moment] ?? "intro"}
            headband={headband}
            size={250}
          />
        </div>
      )}
      <Panel tone="strong" className="flex flex-col gap-2.5">
        <FocusTitle>{title}</FocusTitle>
        {text && <div className="g-body m-0">{text}</div>}
      </Panel>
      {speech && picture ? (
        // they stand beside the page already: their words need no second face
        <Panel tone="strong" className="py-3">
          <b className="g-who mb-1">{NAME[speech.who]}</b>
          <p className="g-body m-0">{speech.text}</p>
        </Panel>
      ) : speech ? (
        <Speech who={speech.who}>{speech.text}</Speech>
      ) : (
        said && (
          <Speech who={said.who}>
            {t(said.key)} <Listen line={said.key} />
          </Speech>
        )
      )}
      {extra}
      <Foot>{children}</Foot>
    </Screen>
  );
}
