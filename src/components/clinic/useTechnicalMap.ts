/**
 * What the carer's map reads from the API, kept on one drawing of the person's map.
 *
 * The map is redrawn from time to time and every place on it moves, so a period, the
 * layers and the landscape can only be put together when they carry the same version. The
 * version is part of each query's key; when an answer comes back on another one the
 * landscape is asked again, once, and everything follows (gap L26).
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { api, ApiRequestError } from "@/lib/api";
import type { LayerSource } from "@/lib/landscapeLayers";
import type { StimulusSession } from "@/lib/protocol/session";
import { useResultsSource } from "@/lib/resultsSource";
import {
  type DayRange,
  type PeriodMap,
  rangeQuery,
  sameMap,
} from "@/lib/technicalMap";
import {
  PROGRAM_TITLE,
  type SubjectLandscape,
  type Timeline,
  useSubjectLandscape,
} from "@/lib/therapy";
import type { SignalPreview } from "@/lib/types";

/** The seconds of signal around the chosen one, on either side. */
export const TRACE_HALF_S = 5;

/** What the map needs of a session: its day, its name and the trail it left. */
export type MapSession = Pick<
  StimulusSession,
  "id" | "recording_id" | "started_at" | "title"
> & { params?: StimulusSession["params"] | null };

/** The longest a timeline goes back, in weeks (the backend caps at a year). */
const YEAR = 52;

/** The sessions of a timeline, newest first as the list of a patient's sessions comes. */
export function sessionsOf(timeline: Pick<Timeline, "sessions">): MapSession[] {
  return timeline.sessions
    .map(({ id, recording_id, started_at, title }) => ({
      id,
      recording_id,
      started_at,
      title,
      params: title === PROGRAM_TITLE ? { program: true } : null,
    }))
    .reverse();
}

export interface MapPeriodData {
  range: DayRange;
  period?: PeriodMap;
  layers?: LayerSource;
}

export function useTechnicalMap(
  subjectId: string,
  ranges: readonly DayRange[],
  /** The other layers are a bigger answer: asked only when one of them is looked at. */
  withLayers: boolean
) {
  const client = useQueryClient();
  const source = useResultsSource();
  const landscape = useSubjectLandscape(subjectId);
  const map = landscape.data;
  const root = source.path(subjectId);
  const key = source.key(subjectId);
  const sessions = useQuery({
    queryKey: ["subject-sessions", key],
    // an admin has no list of somebody's sessions, only their timeline
    queryFn: async (): Promise<MapSession[]> =>
      source.recordings
        ? api.get<StimulusSession[]>(`${root}/sessions`)
        : sessionsOf(await api.get<Timeline>(`${root}/timeline?weeks=${YEAR}`)),
  });
  const a = usePeriod(root, key, ranges[0], map, withLayers);
  const b = usePeriod(root, key, ranges[1], map, withLayers);
  const answers = [a, b].flatMap((p) => [p.period.data, p.layers.data]);
  const moved =
    map !== undefined &&
    answers.some((answer) => answer !== undefined && !sameMap(answer, map));
  useEffect(() => {
    if (moved)
      void client.invalidateQueries({
        queryKey: ["subject-landscape", key],
      });
  }, [client, moved, key]);
  const shown = ranges.length > 1 ? [a, b] : [a];
  const [dataA, dataB] = [a.period.data, b.period.data];
  const [layersA, layersB] = [a.layers.data, b.layers.data];
  const periods = useMemo((): MapPeriodData[] => {
    const both = [
      { period: dataA, layers: layersA },
      { period: dataB, layers: layersB },
    ];
    return ranges.map((range, k) =>
      moved ? { range } : { range, ...both[k] }
    );
  }, [ranges, moved, dataA, dataB, layersA, layersB]);
  return {
    landscape,
    sessions,
    /** The map changed under the page: what is on screen is being asked again. */
    moved,
    periods,
    error:
      shown.find((p) => p.period.isError)?.period.error ??
      shown.find((p) => p.layers.isError)?.layers.error ??
      null,
  };
}

function usePeriod(
  /** Where the person's results are asked for, and their name in a query's key. */
  root: string,
  key: string,
  range: DayRange | undefined,
  map: SubjectLandscape | undefined,
  withLayers: boolean
) {
  const query = range ? rangeQuery(range) : "";
  const enabled = range !== undefined && map !== undefined;
  const period = useQuery({
    queryKey: ["subject-landscape-period", key, map?.version, query],
    queryFn: () => api.get<PeriodMap>(`${root}/landscape/period${query}`),
    enabled,
    staleTime: 60_000,
    retry: retryUnlessRefused,
  });
  const layers = useQuery({
    queryKey: ["subject-landscape-layers", key, map?.version, query],
    queryFn: () => api.get<LayerSource>(`${root}/landscape/layers${query}`),
    enabled: enabled && withLayers,
    staleTime: 60_000,
    retry: retryUnlessRefused,
  });
  return { period, layers };
}

/** An answer of the API is an answer; only a failed connection is tried again. */
const retryUnlessRefused = (count: number, error: unknown) =>
  !(error instanceof ApiRequestError && error.status < 500) && count < 2;

/** The cleaned signal around second `t`, in steps, so moving about asks for it seldom. */
export function useTrace(recordingId: string | null, t: number | null) {
  const from =
    t === null
      ? 0
      : Math.max(0, Math.floor(t / TRACE_HALF_S) * TRACE_HALF_S - TRACE_HALF_S);
  return useQuery({
    queryKey: ["signal", recordingId, "clean", from, "trace"],
    queryFn: () =>
      api.get<SignalPreview>(
        `recordings/${recordingId}/signal?start=${from}&duration=${3 * TRACE_HALF_S}&stage=clean`
      ),
    enabled: recordingId !== null && t !== null,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === recordingId ? previous : undefined,
    staleTime: Infinity,
    retry: retryUnlessRefused,
  });
}
