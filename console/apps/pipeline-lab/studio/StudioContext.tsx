"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState } from "react";
import { useOps, useOpsEnv } from "@console/components/env";
import type { EnvId } from "@console/lib/env";
import { defaultExperiment } from "./lib/dag";
import { runIsActive, type StudioTab } from "./lib/studio";
import type {
  LabGraphExperiment,
  LabOptions,
  LabRun,
  LabRunItem,
  OpsClient,
} from "./lib/types";

const POLL_MS = 2500;

export interface StudioState {
  env: EnvId | null;
  client: OpsClient;
  options: LabOptions | undefined;
  experiment: LabGraphExperiment;
  setExperiment: (next: LabGraphExperiment) => void;
  tab: StudioTab;
  setTab: (tab: StudioTab) => void;
  runId: string | null;
  setRunId: (id: string | null) => void;
  run: LabRun | undefined;
  runs: LabRunItem[];
  submit: () => void;
  submitting: boolean;
  submitError: unknown;
}

const StudioContext = createContext<StudioState | null>(null);

/**
 * Gives the Studio's tabs a state made elsewhere: the seam for component tests and for
 * a stand-alone deployment that holds its own state. `StudioProvider` is the console's.
 */
export function StudioStateProvider({
  value,
  children,
}: {
  value: StudioState;
  children: React.ReactNode;
}) {
  return (
    <StudioContext.Provider value={value}>{children}</StudioContext.Provider>
  );
}

/** The Studio's shared state; throws outside `StudioProvider`. */
export function useStudio(): StudioState {
  const value = useContext(StudioContext);
  if (!value) throw new Error("useStudio outside StudioProvider");
  return value;
}

/**
 * Holds what every tab shares: the experiment being built, the selected run (polled only
 * while queued or running, decision 0014) and the run history. The environment is the
 * console's switch (`useOpsEnv`); changing it drops the selected run, which belongs to
 * the environment it read.
 */
export function StudioProvider({
  initial,
  children,
}: {
  initial?: LabGraphExperiment;
  children: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const { env } = useOpsEnv();
  const client = useOps();
  const [experiment, setExperiment] = useState<LabGraphExperiment>(
    initial ?? defaultExperiment
  );
  const [tab, setTab] = useState<StudioTab>(initial ? "canvas" : "compass");
  const [runId, setRunId] = useState<string | null>(null);
  const [runEnv, setRunEnv] = useState(env);
  if (runEnv !== env) {
    setRunEnv(env);
    setRunId(null);
  }

  const options = useQuery({
    queryKey: ["studio-options", env],
    queryFn: () => client.get<LabOptions>("lab/options"),
    enabled: env !== null,
  });

  const runs = useQuery({
    queryKey: ["studio-runs", env],
    queryFn: () => client.get<LabRunItem[]>("lab/runs"),
    enabled: env !== null,
  });

  const run = useQuery({
    queryKey: ["studio-run", env, runId],
    queryFn: () => client.get<LabRun>(`lab/runs/${runId}`),
    enabled: env !== null && runId !== null,
    refetchInterval: (q) => (runIsActive(q.state.data) ? POLL_MS : false),
  });

  // A run that just finished changes the history's status column.
  const finished = run.data?.status;
  useEffect(() => {
    if (finished === "done" || finished === "failed") {
      void queryClient.invalidateQueries({ queryKey: ["studio-runs", env] });
    }
  }, [finished, env, queryClient]);

  const submit = useMutation({
    mutationFn: (body: LabGraphExperiment) =>
      client.post<LabRun>("lab/runs", body),
    onSuccess: (created) => {
      queryClient.setQueryData(["studio-run", env, created.id], created);
      setRunId(created.id);
      void queryClient.invalidateQueries({ queryKey: ["studio-runs", env] });
    },
  });

  const value: StudioState = {
    env,
    client,
    options: options.data,
    experiment,
    setExperiment,
    tab,
    setTab,
    runId,
    setRunId,
    run: run.data,
    runs: runs.data ?? [],
    submit: () => submit.mutate(experiment),
    submitting: submit.isPending,
    submitError: submit.error,
  };

  return (
    <StudioContext.Provider value={value}>{children}</StudioContext.Provider>
  );
}
