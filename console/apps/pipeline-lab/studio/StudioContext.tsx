"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { createContext, useContext, useEffect, useState } from "react";
import { useOps, useOpsEnv } from "@console/components/env";
import type { EnvId } from "@console/lib/env";
import { defaultExperiment } from "./lib/dag";
import {
  deleteExperiment,
  isDirty,
  listExperiments,
  saveExperiment,
  type SavedExperiment,
} from "./lib/experiments";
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
  /** The saved experiment being edited, or null for one never saved. */
  savedId: string | null;
  /** Whether the experiment changed since it was last saved or opened. */
  dirty: boolean;
  /** Saves the experiment on the person's account (`lib/experiments.ts`). */
  save: () => void;
  /** Whether a save is on its way. */
  saving: boolean;
  /** Why the last save, delete or list failed, if it did. */
  saveError: unknown;
  /** Opens a saved experiment, or a fresh one with `null`; asks first when dirty. */
  openExperiment: (entry: SavedExperiment | null) => void;
  /** The saved experiments, most recent first. */
  saved: SavedExperiment[];
  /** Removes a saved experiment. */
  removeSaved: (id: string) => void;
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
  const tx = useTranslations("console.pipelineLab.studio.experiments");
  const { env } = useOpsEnv();
  const client = useOps();
  const [experiment, setExperiment] = useState<LabGraphExperiment>(
    initial ?? defaultExperiment
  );
  const [tab, setTab] = useState<StudioTab>(initial ? "canvas" : "compass");
  const [savedId, setSavedId] = useState<string | null>(null);
  // What the experiment was when last saved or opened: unsaved changes are the difference.
  const [baseline, setBaseline] = useState<LabGraphExperiment>(
    () => initial ?? experiment
  );
  const savedList = useQuery({
    queryKey: ["studio-saved-experiments"],
    queryFn: () => listExperiments(client),
  });
  const saveMutation = useMutation({
    mutationFn: (args: { id: string | null; experiment: LabGraphExperiment }) =>
      saveExperiment(client, args.id, args.experiment),
    onSuccess: (entry, args) => {
      setSavedId(entry.id);
      setBaseline(args.experiment);
      void queryClient.invalidateQueries({
        queryKey: ["studio-saved-experiments"],
      });
    },
  });
  const removeMutation = useMutation({
    mutationFn: (id: string) => deleteExperiment(client, id),
    onSuccess: (_, id) => {
      if (id === savedId) setSavedId(null);
      void queryClient.invalidateQueries({
        queryKey: ["studio-saved-experiments"],
      });
    },
  });
  const dirty = isDirty(experiment, baseline);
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

  // Leaving the page with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return;
    function onLeave(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  function save() {
    if (!saveMutation.isPending)
      saveMutation.mutate({ id: savedId, experiment });
  }

  function openExperiment(entry: SavedExperiment | null) {
    if (dirty && !window.confirm(tx("unsavedPrompt"))) return;
    const next = entry ? entry.experiment : defaultExperiment();
    setExperiment(next);
    setBaseline(next);
    setSavedId(entry ? entry.id : null);
    setRunId(null);
    setTab(entry ? "canvas" : "compass");
  }

  function removeSaved(id: string) {
    removeMutation.mutate(id);
  }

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
    savedId,
    dirty,
    save,
    openExperiment,
    saved: savedList.data ?? [],
    saving: saveMutation.isPending,
    saveError: saveMutation.error ?? removeMutation.error ?? savedList.error,
    removeSaved,
  };

  return (
    <StudioContext.Provider value={value}>{children}</StudioContext.Provider>
  );
}
