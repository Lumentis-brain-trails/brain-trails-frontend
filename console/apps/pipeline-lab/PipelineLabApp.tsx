"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui";
import { useOpsEnv } from "@console/components/env";
import type { AppPageProps } from "@console/lib/manifest";
import { isGraphConfig, toGraph } from "./lib/graph";
import { fromExperiment } from "./lib/lab";
import type { LabGraphExperiment } from "@console/lib/client";
import { RunView } from "./sections/RunView";
import { Studio } from "./studio/Studio";

/** A run id from the address, or null when it is not one. */
function runParam(value: string | null): string | null {
  return value && /^[0-9a-f-]{36}$/i.test(value) ? value : null;
}

/**
 * The lab's screen: the Lumentis Studio, where pipelines are built and run, or one run
 * (`?run=<id>`). The run lives in the address, so a link to a result opens that result;
 * going back returns to the Studio. "Edit a copy" opens a run's experiment in the
 * Studio. A run belongs to the environment it read, so switching the environment drops
 * it from the address (replacing the entry).
 */
function Lab() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const runId = runParam(search.get("run"));
  const { env } = useOpsEnv();
  // A new key remounts the Studio on a copied experiment.
  const [start, setStart] = useState<{
    key: number;
    experiment?: LabGraphExperiment;
  }>({ key: 0 });

  const open = useCallback(
    (id: string | null, how: "push" | "replace" = "push") => {
      const params = new URLSearchParams(search.toString());
      params.delete("run");
      if (id) params.set("run", id);
      const query = params.toString();
      router[how](query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [router, pathname, search]
  );

  // The environment comes from the address too, so by the time it changes `search`
  // already holds the new `env`: dropping `run` keeps it.
  const seenEnv = useRef(env);
  useEffect(() => {
    if (seenEnv.current === env) return;
    seenEnv.current = env;
    if (runId) open(null, "replace");
  }, [env, runId, open]);

  if (runId) {
    return (
      <RunView
        key={runId}
        runId={runId}
        onBack={() => open(null)}
        onOpen={open}
        onCopy={(config) => {
          // The Studio builds step graphs; an older form experiment becomes one.
          setStart((s) => ({
            key: s.key + 1,
            experiment: isGraphConfig(config)
              ? config
              : toGraph(fromExperiment(config)),
          }));
          open(null);
        }}
      />
    );
  }
  return <Studio key={start.key} initial={start.experiment} />;
}

/**
 * Pipeline lab: EEG analysis experiments on one environment's stored recordings, built
 * as step graphs in the Lumentis Studio and run in the background by bt-ops (backend
 * OPS-0006, OPS-0009). The app takes the whole window (`fullWindow` in its manifest).
 */
export function PipelineLabApp({ semver }: AppPageProps) {
  return (
    <div data-version={semver} className="flex min-h-0 flex-1 flex-col">
      <Suspense fallback={<Skeleton className="h-64" />}>
        <Lab />
      </Suspense>
    </div>
  );
}
