"use client";

/**
 * The trail to the flag, offered once at the end of a session with the headband: a
 * choice the person can decline in one press, the notice about pictures that move the
 * first time, then the walk itself. Twin of the phone app's `HikeMoment`.
 *
 * It is shown only when everything allows it (`useHikeOffer`); whoever shows it has
 * checked. "Not today" is remembered until midnight in this browser, and the session
 * ends as it always does. Only a neurofeedback block may show a picture that follows
 * the brain (backend V4-0009): this is that block, and nothing of it is drawn before
 * the person said yes.
 */
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Who } from "@/components/cast/shapes";
import { BigButton, Foot, Screen } from "@/components/glass";
import { useIsland } from "@/components/island/useIsland";
import { Moment } from "@/components/moments/Moment";
import type { BrainLandscape } from "@/lib/brainLandscape";
import {
  HIKE_SECONDS,
  type HikeTarget,
  noticeRead,
  rememberDecline,
  rememberNotice,
} from "@/lib/hike/block";
import { groundOf, modelFor } from "@/lib/hike/ground";
import type { HikeEnd } from "@/lib/hike/run";
import { type ModelPicture, pictureOf } from "@/lib/islandPicture";
import type { BandPacket } from "@/lib/muse/band";
import type { MarkerDraft } from "@/lib/protocol/marker";
import { HikeStage } from "./HikeStage";

export function HikeMoment({
  person,
  who,
  sessionId,
  baseUrl,
  map,
  target,
  signal,
  connected,
  emit,
  onDone,
}: {
  /** The account's id: what this browser remembers is remembered for them. */
  person: string;
  who: Who;
  sessionId: string;
  baseUrl: string;
  map: BrainLandscape;
  target: HikeTarget;
  signal: (listener: (packet: BandPacket) => void) => () => void;
  connected: boolean;
  emit: (draft: MarkerDraft, atHostMs?: number) => void;
  /** Declined, or walked and read: the session ends as it always does. */
  onDone: (how: HikeEnd | "declined") => void;
}) {
  const t = useTranslations("hike");
  const [at, setAt] = useState<"offer" | "notice" | "stage">("offer");
  // The island the trail is drawn on, asked for while the person reads the offer. A
  // refusal is an answer too: the walk is then drawn on the map's own ground.
  const island = useIsland();
  const ground = useMemo(() => groundOf(map, island.data), [map, island.data]);
  // the island as the picture of its 3D model, when there is one of this very drawing
  const model = useMemo<ModelPicture | null>(() => {
    const sent = island.data ? pictureOf(island.data) : null;
    if (!sent) return null;
    const { url, ...frame } = sent;
    return modelFor(map, island.data, { ...frame, source: { uri: url } });
  }, [map, island.data]);

  // the question is on the timeline once, with which place the flag would stand on
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    emit({
      label: "hike_offered",
      kind: "system",
      meta: { preset: target.preset },
    });
  });

  const decline = () => {
    rememberDecline(person);
    emit({ label: "hike_declined", kind: "system", meta: { at } });
    onDone("declined");
  };

  if (at === "offer")
    return (
      <Moment
        key="hike-offer"
        moment="between"
        who={who}
        headband
        pose="walk"
        title={t("offer.title")}
        text={t("offer.text", {
          minutes: Math.max(1, Math.round(HIKE_SECONDS.walk / 60)),
        })}
      >
        <BigButton
          icon="play"
          onClick={() => {
            emit({ label: "hike_accepted", kind: "system" });
            setAt(noticeRead(person) ? "stage" : "notice");
          }}
        >
          {t("offer.yes")}
        </BigButton>
        <BigButton kind="quiet" onClick={decline}>
          {t("offer.no")}
        </BigButton>
      </Moment>
    );

  if (at === "notice")
    return (
      <Moment
        key="hike-notice"
        moment="between"
        who={who}
        pose="explain"
        title={t("notice.title")}
        text={
          <>
            {t("notice.body")}
            <br />
            <br />
            {t("notice.stop")}
          </>
        }
      >
        <BigButton
          onClick={() => {
            rememberNotice(person);
            setAt("stage");
          }}
        >
          {t("notice.agree")}
        </BigButton>
        <BigButton kind="quiet" onClick={decline}>
          {t("notice.no")}
        </BigButton>
      </Moment>
    );

  // the island's answer is waited for, never the island itself: with none, or with
  // another drawing than the map's, the ground is the map's own
  if (island.isPending)
    return (
      <Screen>
        <Foot>
          <BigButton kind="quiet" onClick={decline}>
            {t("offer.no")}
          </BigButton>
        </Foot>
      </Screen>
    );
  return (
    <HikeStage
      sessionId={sessionId}
      baseUrl={baseUrl}
      map={map}
      target={target}
      ground={ground}
      model={model}
      who={who}
      signal={signal}
      connected={connected}
      emit={emit}
      onEnd={onDone}
    />
  );
}
