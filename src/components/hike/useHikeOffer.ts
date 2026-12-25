"use client";

/**
 * Whether the trail to the flag is offered at the end of this session, and with what:
 * the one place a screen asks. The rule is the phone app's (`hikeOffered` in
 * `lib/hike/block.ts`): everything must say yes, and anything unknown says no.
 *
 * Nothing is asked for unless the session records with a headband, the environment has
 * neurofeedback and the live service, and the person trains alone: no call for the map
 * otherwise, so no trace of the block. The map is the person's own (`GET /landscape`),
 * read once for a session; a refusal is an answer and is not asked again.
 */
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "@/lib/api";
import type { BrainLandscape } from "@/lib/brainLandscape";
import { useAppConfig } from "@/lib/features";
import {
  type HikeTarget,
  declinedToday,
  hikeOffered,
  hikeTarget,
  liveHikeOn,
} from "@/lib/hike/block";
import { useMe } from "@/lib/me";

export interface HikeOffer {
  /** The account's id. */
  person: string;
  /** `GET /config`'s `live_url`: where the live room's sockets are. */
  baseUrl: string;
  map: BrainLandscape;
  target: HikeTarget;
}

export function useHikeOffer(headband: boolean): HikeOffer | null {
  const config = useAppConfig().data;
  const me = useMe().data;
  const patient = me ? me.is_client === true : undefined;
  const on = headband && liveHikeOn(config) && patient === false;
  const map = useQuery({
    queryKey: ["landscape"],
    queryFn: () => api.get<BrainLandscape>("landscape"),
    enabled: on,
    retry: false,
    // the map moves only when a recording was analysed: one answer serves a session
    staleTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  }).data;
  // read once for the account: a "Not today" said in this session ends the offer itself
  const person = me?.id;
  const declined = useMemo(
    () => (person ? declinedToday(person) : false),
    [person]
  );
  if (
    !me ||
    !liveHikeOn(config) ||
    !hikeOffered({ headband, config, patient, map, declined }) ||
    !map
  )
    return null;
  const target = hikeTarget(map);
  return target && { person: me.id, baseUrl: config.live_url, map, target };
}
