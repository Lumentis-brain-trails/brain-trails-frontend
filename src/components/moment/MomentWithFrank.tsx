"use client";

/**
 * The moment with Frank, on screen: his question with two equal answers, the clearing,
 * and back to the next game (backend plan V6, guide 05 §4).
 *
 * Whoever shows it has already decided that he comes (`useMoment`); this only asks, keeps
 * company for two minutes at most, and calls `onDone`. The words never say why he came:
 * nobody is told that their attention went anywhere.
 */
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Character } from "@/components/cast/Character";
import {
  BigButton,
  Foot,
  Panel,
  Screen,
  SkyHeader,
  Speech,
  Voice,
} from "@/components/glass";
import type { ClearingEnd } from "@/lib/neurofeedback/moment";
import type { EegFeed } from "@/lib/protocol/types";
import { ClearingScene } from "./ClearingScene";
import styles from "./moment.module.css";
import { useClearing } from "./useClearing";
import type { MomentEmit, MomentOffer } from "./useMoment";

export interface MomentWithFrankProps extends MomentOffer {
  signal: EegFeed | undefined;
  emit: MomentEmit;
  /** The next game's name, for the last screen; without it he just says "the next one". */
  next?: string;
}

/** Reached at this point of the path: the words change once, not at every step. */
const NEAR = 0.85;
/** One narrow column on any window: this is a page to rest on, not to look around. */
const COLUMN = "max-w-[640px]";
/** In the wood the light is in the clearing. */
const NO_SUN = { x: 0.5, y: 0.5, r: 0 };

/** The screen's title takes the focus, so a screen reader starts from the new words. */
function useFocusOnMount() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return ref;
}

/** How much of the two minutes is gone: a ring, no counting down. */
function Ring({ elapsed, label }: { elapsed: number; label: string }) {
  const around = 2 * Math.PI * 25;
  return (
    <svg
      width="62"
      height="62"
      viewBox="0 0 62 62"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(elapsed * 100)}
      className={styles.ring}
    >
      <circle cx="31" cy="31" r="25" stroke="rgba(255,255,255,.28)" />
      <circle
        cx="31"
        cy="31"
        r="25"
        stroke="#fbd460"
        strokeLinecap="round"
        strokeDasharray={around}
        strokeDashoffset={around * (1 - elapsed)}
        transform="rotate(-90 31 31)"
        className={styles.gone}
      />
    </svg>
  );
}

function Ask({ onAnswer }: { onAnswer: MomentOffer["onAnswer"] }) {
  const t = useTranslations("moment");
  const title = useFocusOnMount();
  return (
    <Screen
      sky="pine"
      horizon={300}
      trail={false}
      label={t("label")}
      className={COLUMN}
    >
      <SkyHeader
        title={
          <span
            ref={title}
            tabIndex={-1}
            style={{ outline: "none", boxShadow: "none" }}
          >
            {t("ask.title")}
          </span>
        }
        height={270}
        figure={<Character who="frank" pose="wave" size={220} headband />}
      />
      <Voice who="frank">{t("ask.text")}</Voice>
      <Foot>
        {/* the same button twice: neither answer is the right one */}
        <BigButton kind="quiet" onClick={() => onAnswer("yes")}>
          {t("ask.yes")}
        </BigButton>
        <BigButton kind="quiet" onClick={() => onAnswer("keep_playing")}>
          {t("ask.no")}
        </BigButton>
      </Foot>
    </Screen>
  );
}

function InTheClearing({
  onEnd,
  ...pause
}: Pick<MomentWithFrankProps, "number" | "threshold" | "signal" | "emit"> & {
  onEnd: (how: ClearingEnd) => void;
}) {
  const t = useTranslations("moment");
  const title = useFocusOnMount();
  const { walk, elapsed, leave } = useClearing({ ...pause, onEnd });
  const near = walk >= NEAR;
  return (
    <Screen
      sky="pine"
      horizon={260}
      trail={false}
      sun={NO_SUN}
      label={t("label")}
      className={COLUMN}
    >
      <SkyHeader
        title={
          <span
            ref={title}
            tabIndex={-1}
            style={{ outline: "none", boxShadow: "none" }}
          >
            {t("clearing.title")}
          </span>
        }
        below={t("clearing.below")}
        action={<Ring elapsed={elapsed} label={t("clearing.time")} />}
      />
      <Panel pad={false} solid className={styles.frame}>
        <ClearingScene
          walk={walk}
          you={t("clearing.you")}
          there={t("clearing.there")}
          label={t("clearing.scene")}
        />
      </Panel>
      <div aria-live="polite">
        <Speech who="frank" mood="calm" headband>
          {near ? t("clearing.near") : t("clearing.far")}
        </Speech>
      </div>
      <Foot>
        <BigButton kind="quiet" onClick={leave}>
          {t("clearing.leave")}
        </BigButton>
      </Foot>
    </Screen>
  );
}

function Back({ next, onDone }: { next?: string; onDone: () => void }) {
  const t = useTranslations("moment");
  const title = useFocusOnMount();
  return (
    <Screen sky="leaf" horizon={300} label={t("label")} className={COLUMN}>
      <SkyHeader
        title={
          <span
            ref={title}
            tabIndex={-1}
            style={{ outline: "none", boxShadow: "none" }}
          >
            {t("back.title")}
          </span>
        }
        height={270}
        figure={<Character who="frank" pose="walk" size={220} headband />}
      />
      <Voice who="frank">
        {next ? t("back.textNext", { game: next }) : t("back.text")}
      </Voice>
      <Foot>
        <BigButton icon="play" onClick={onDone}>
          {t("back.go")}
        </BigButton>
      </Foot>
    </Screen>
  );
}

export function MomentWithFrank({
  onAnswer,
  onDone,
  next,
  ...pause
}: MomentWithFrankProps) {
  const [at, setAt] = useState<"ask" | "clearing" | "back">("ask");
  if (at === "ask")
    return (
      <Ask
        onAnswer={(answer) => {
          onAnswer(answer);
          if (answer === "yes") setAt("clearing");
          else onDone();
        }}
      />
    );
  if (at === "clearing")
    return (
      <InTheClearing
        {...pause}
        // who asked for the game gets the game, not another screen
        onEnd={(how) => (how === "left" ? onDone() : setAt("back"))}
      />
    );
  return <Back next={next} onDone={onDone} />;
}
