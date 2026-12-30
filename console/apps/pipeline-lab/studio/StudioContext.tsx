"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useOps, useOpsEnv } from "@console/components/env";
import type { EnvId } from "@console/lib/env";
import { defaultExperiment } from "./lib/dag";
import {
  browserStorage,
  deleteExperiment,
  isDirty,
  listExperiments,
  mergeSavedExperiments,
  saveExperiment,
  type SavedExperiment,
} from "./lib/experiments";
import { runIsActive, type StudioStage, type StudioTab } from "./lib/studio";
import type {
  LabGraphExperiment,
  LabOptions,
  LabRun,
  LabRunItem,
  OpsClient,
  SavedExperimentIn,
  SavedExperimentOut,
} from "./lib/types";

const POLL_MS = 2500;

export interface StudioState {
  env: EnvId | null;
  client: OpsClient;
  options: LabOptions | undefined;
  experiment: LabGraphExperiment;
  setExperiment: (next: LabGraphExperiment) => void;
  stage: StudioStage;
  setStage: (stage: StudioStage) => void;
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
  /** Whether the current savedId is persisted on the researcher's bt-ops account. */
  savedOnServer: boolean;
  /** Whether a server save is currently in flight. */
  saving: boolean;
  /** Whether the experiment changed since it was last saved or opened. */
  dirty: boolean;
  /** Saves the experiment to the researcher's account (with localStorage backup). */
  save: () => void;
  /** Opens a saved experiment, or a fresh one with `null`; asks first when dirty. */
  openExperiment: (entry: SavedExperiment | null) => void;
  /** The saved experiments (account + any unsynced local drafts), most recent first. */
  saved: SavedExperiment[];
  /** Removes a saved experiment from both account and localStorage. */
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
 * Holds what every tab shares: the experiment being built, account-synced saved drafts,
 * the selected run (polled only while queued or running, decision 0014), and run history.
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
  const [stage, setStage] = useState<StudioStage>(
    initial ? "workspace" : "setup"
  );
  const [tab, setTab] = useState<StudioTab>("canvas");
  const [savedId, setSavedId] = useState<string | null>(null);
  const [savedOnServer, setSavedOnServer] = useState(false);
  const [baseline, setBaseline] = useState<LabGraphExperiment>(
    () => initial ?? experiment
  );
  const [localSaved, setLocalSaved] = useState<SavedExperiment[]>(() =>
    listExperiments(browserStorage())
  );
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

  const serverExperiments = useQuery({
    queryKey: ["studio-experiments"],
    queryFn: () => client.get<SavedExperimentOut[]>("lab/experiments"),
    enabled: env !== null,
  });

  const saved = useMemo(
    () => mergeSavedExperiments(serverExperiments.data, localSaved),
    [serverExperiments.data, localSaved]
  );

  const run = useQuery({
    queryKey: ["studio-run", env, runId],
    queryFn: () => client.get<LabRun>(`lab/runs/${runId}`),
    enabled: env !== null && runId !== null,
    refetchInterval: (q) => (runIsActive(q.state.data) ? POLL_MS : false),
  });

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

  const persistServer = useMutation({
    mutationFn: async (args: {
      id: string | null;
      onServer: boolean;
      exp: LabGraphExperiment;
    }) => {
      const payload: SavedExperimentIn = {
        title: args.exp.title ?? "",
        config: args.exp as unknown as Record<string, unknown>,
      };
      if (args.id && args.onServer) {
        return client.put<SavedExperimentOut>(
          `lab/experiments/${args.id}`,
          payload
        );
      }
      return client.post<SavedExperimentOut>("lab/experiments", payload);
    },
    onSuccess: (row, vars) => {
      // Remove any old local-only draft id once promoted to the account store
      if (vars.id && vars.id !== row.id) {
        deleteExperiment(browserStorage(), vars.id);
      }
      saveExperiment(
        browserStorage(),
        row.id,
        vars.exp,
        new Date(row.updated_at),
        undefined,
        true
      );
      setSavedId(row.id);
      setSavedOnServer(true);
      setBaseline(vars.exp);
      setLocalSaved(listExperiments(browserStorage()));
      void queryClient.invalidateQueries({ queryKey: ["studio-experiments"] });
    },
  });

  useEffect(() => {
    if (!dirty) return;
    function onLeave(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  function save() {
    const localEntry = saveExperiment(
      browserStorage(),
      savedId,
      experiment,
      new Date(),
      undefined,
      savedOnServer
    );
    setSavedId(localEntry.id);
    setBaseline(experiment);
    setLocalSaved(listExperiments(browserStorage()));
    if (env !== null) {
      persistServer.mutate({
        id: localEntry.id,
        onServer: savedOnServer,
        exp: experiment,
      });
    }
  }

  function openExperiment(entry: SavedExperiment | null) {
    if (dirty && !window.confirm(tx("unsavedPrompt"))) return;
    const next = entry ? entry.experiment : defaultExperiment();
    setExperiment(next);
    setBaseline(next);
    setSavedId(entry ? entry.id : null);
    setSavedOnServer(Boolean(entry?.synced));
    setRunId(null);
    setStage(entry ? "workspace" : "setup");
    setTab("canvas");
  }

  function removeSaved(id: string) {
    const target = saved.find((e) => e.id === id);
    deleteExperiment(browserStorage(), id);
    setLocalSaved(listExperiments(browserStorage()));
    if (id === savedId) {
      setSavedId(null);
      setSavedOnServer(false);
    }
    if (target?.synced && env !== null) {
      void client
        .delete(`lab/experiments/${id}`)
        .then(() =>
          queryClient.invalidateQueries({ queryKey: ["studio-experiments"] })
        )
        .catch(() => {});
    }
  }

  const value: StudioState = {
    env,
    client,
    options: options.data,
    experiment,
    setExperiment,
    stage,
    setStage,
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
    savedOnServer,
    saving: persistServer.isPending,
    dirty,
    save,
    openExperiment,
    saved,
    removeSaved,
  };

  return (
    <StudioContext.Provider value={value}>{children}</StudioContext.Provider>
  );
}
