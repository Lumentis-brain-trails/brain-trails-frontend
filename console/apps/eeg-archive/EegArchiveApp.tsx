"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Suspense, useCallback, useEffect, useRef } from "react";
import { Skeleton } from "@/components/ui";
import { useOpsEnv } from "@console/components/env";
import type { AppPageProps } from "@console/lib/manifest";
import { keyParam } from "./lib/archive";
import { PersonView } from "./sections/PersonView";
import { RecordingList } from "./sections/RecordingList";
import { RecordingView } from "./sections/RecordingView";

export type Open = (
  what: { recording?: string; person?: string } | null,
  how?: "push" | "replace"
) => void;

/**
 * The archive's screen: the list, one recording (`?recording=<key>`) or one person
 * (`?person=<key>`). Keys belong to one environment, so switching it drops them from
 * the address (replacing the entry) and shows that environment's list.
 */
function Archive() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const recording = keyParam(search.get("recording"));
  const person = keyParam(search.get("person"));
  const { env } = useOpsEnv();

  const open: Open = useCallback(
    (what, how = "push") => {
      const params = new URLSearchParams(search.toString());
      params.delete("recording");
      params.delete("person");
      if (what?.recording) params.set("recording", what.recording);
      if (what?.person) params.set("person", what.person);
      const query = params.toString();
      router[how](query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [router, pathname, search]
  );

  const seenEnv = useRef(env);
  useEffect(() => {
    if (seenEnv.current === env) return;
    seenEnv.current = env;
    if (recording || person) open(null, "replace");
  }, [env, recording, person, open]);

  if (recording)
    return (
      <RecordingView key={recording} recordingKey={recording} open={open} />
    );
  if (person) return <PersonView key={person} personKey={person} open={open} />;
  return <RecordingList open={open} />;
}

/**
 * EEG archive: the research-consented recordings of one environment under
 * pseudonymous keys; a recording's raw and clean signal, markers, blocks and REVE
 * trail; a person's recordings in time (backend OPS-0007). Read-only.
 */
export function EegArchiveApp({ semver }: AppPageProps) {
  const t = useTranslations("console.eegArchive");
  return (
    <div data-version={semver} className="grid max-w-6xl gap-6">
      <p className="text-ink-2">{t("intro")}</p>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <Archive />
      </Suspense>
    </div>
  );
}
