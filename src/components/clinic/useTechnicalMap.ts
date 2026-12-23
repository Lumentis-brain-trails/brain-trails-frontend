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
import {
  type DayRange,
  type PeriodMap,
  rangeQuery,
  sameMap,
} from "@/lib/technicalMap";
import { type SubjectLandscape, useSubjectLandscape } from "@/lib/therapy";
import type { SignalPreview } from "@/lib/types";

/** The seconds of signal around the chosen one, on either side. */
export const TRACE_HALF_S = 5;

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
  const landscape = useSubjectLandscape(subjectId);
  const map = landscape.data;
  const sessions = useQuery({
    queryKey: ["subject-sessions", subjectId],
    queryFn: () => api.get<StimulusSession[]>(`subjects/${subjectId}/sessions`),
  });
  const a = usePeriod(subjectId, ranges[0], map, withLayers);
  const b = usePeriod(subjectId, ranges[1], map, withLayers);
  const answers = [a, b].flatMap((p) => [p.period.data, p.layers.data]);
  const moved =
    map !== undefined &&
    answers.some((answer) => answer !== undefined && !sameMap(answer, map));
  useEffect(() => {
    if (moved)
      void client.invalidateQueries({
        queryKey: ["subject-landscape", subjectId],
      });
  }, [client, moved, subjectId]);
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
  subjectId: string,
  range: DayRange | undefined,
  map: SubjectLandscape | undefined,
  withLayers: boolean
) {
  const query = range ? rangeQuery(range) : "";
  const enabled = range !== undefined && map !== undefined;
  const period = useQuery({
    queryKey: ["subject-landscape-period", subjectId, map?.version, query],
    queryFn: () =>
      api.get<PeriodMap>(`subjects/${subjectId}/landscape/period${query}`),
    enabled,
    staleTime: 60_000,
    retry: retryUnlessRefused,
  });
  const layers = useQuery({
    queryKey: ["subject-landscape-layers", subjectId, map?.version, query],
    queryFn: () =>
      api.get<LayerSource>(`subjects/${subjectId}/landscape/layers${query}`),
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
