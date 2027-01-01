/**
 * A patient's path as their carer decides it (backend `app/routers/programs.py`): enrol,
 * targets, end. The patient's own view of it is `lib/programs.ts`.
 */
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import type { ExerciseDetail } from "@/lib/exercises/host";
import { SUBJECTS_QUERY_KEY } from "@/lib/subjects";

export type PatientProgram = components["schemas"]["SubjectProgramOut"];
export type ProgramCard = components["schemas"]["ProgramOut"];

/** What a carer may ask for; null clears one, absent leaves it as it is. */
export interface TargetsPatch {
  sessions_per_week?: number | null;
  /** The whole map: a game left out follows the person again. */
  levels?: Record<string, number>;
}

const programKey = (subjectId: string) =>
  ["subject", subjectId, "program"] as const;

/** The path the person is on; null when there is none. */
export function usePatientProgram(subjectId: string, enabled = true) {
  return useQuery({
    queryKey: programKey(subjectId),
    queryFn: () =>
      api.get<PatientProgram | null>(`subjects/${subjectId}/program`),
    enabled,
  });
}

/** The paths there are to choose from. */
export function useProgramCatalogue(enabled = true) {
  return useQuery({
    queryKey: ["programs"],
    queryFn: () => api.get<ProgramCard[]>("programs"),
    enabled,
    staleTime: 5 * 60_000,
  });
}

/** The levels each game has, by slug; a game that cannot be asked is simply absent. */
export function useLevelRanges(
  slugs: readonly string[]
): Record<string, { min: number; max: number }> {
  return useQueries({
    queries: slugs.map((slug) => ({
      queryKey: ["exercise", slug],
      queryFn: () => api.get<ExerciseDetail>(`exercises/${slug}`),
      staleTime: 5 * 60_000,
      retry: false,
    })),
    combine: (results) =>
      Object.fromEntries(
        results.flatMap((r, i) => {
          const range = r.data?.manifest?.difficulty;
          return range ? [[slugs[i], { min: range.min, max: range.max }]] : [];
        })
      ),
  });
}

function useProgramMutation<V>(
  subjectId: string,
  mutationFn: (variables: V) => Promise<unknown>
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: programKey(subjectId) });
      // the roster and the page's own header say how the path goes
      void queryClient.invalidateQueries({ queryKey: [SUBJECTS_QUERY_KEY] });
    },
  });
}

export function useEnrol(subjectId: string) {
  return useProgramMutation(
    subjectId,
    (body: { program: string; starts_on?: string; targets?: TargetsPatch }) =>
      api.put(`subjects/${subjectId}/program`, body)
  );
}

export function useTargets(subjectId: string) {
  return useProgramMutation(subjectId, (body: TargetsPatch) =>
    api.patch(`subjects/${subjectId}/program/targets`, body)
  );
}

export function useEndProgram(subjectId: string) {
  return useProgramMutation(subjectId, () =>
    api.delete(`subjects/${subjectId}/program`)
  );
}
