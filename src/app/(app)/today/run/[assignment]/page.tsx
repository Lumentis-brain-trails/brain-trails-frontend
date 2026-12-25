"use client";

/**
 * One of the person's own assignments (backend V4-0006, sprint T3), at the version their
 * carer chose, on the black stage with nothing of the app around it.
 *
 * The protocol is read through the assignment (`/me/assignments/{id}/protocol`) - the
 * account cannot open the protocol itself - and the run is started with the assignment,
 * so it is recorded for them in their organisation and counts when it finishes. Back,
 * Decline and the end of the run all lead to Today; the end shows no score. With the
 * remote console on (T5) the run joins the carer's waiting room, if one is open, and is
 * published live; the patient sees only a quiet line saying someone follows.
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { use } from "react";
import { api } from "@/lib/api";
import type { MyAssignment } from "@/lib/subjects";
import { RunProtocol } from "@/components/run/RunProtocol";
import { BackPill, GlassRoot, Notice, Screen } from "@/components/glass";
import { useErrorMessage } from "@/lib/errorMessage";
import { useFeature } from "@/lib/features";
import { useTextSize } from "@/lib/look";

export default function MyRunPage({
  params,
}: {
  params: Promise<{ assignment: string }>;
}) {
  const { assignment } = use(params);
  const t = useTranslations("app.assigned");
  const errorMessage = useErrorMessage();
  const remoteConsole = useFeature("console_remote");
  const liveService = useFeature("live");
  const remote = remoteConsole && liveService;
  // Read once for this run: after it finishes the assignment may be done and gone from
  // the list, and the end screen must not turn into "nothing to do" under the person.
  const mine = useQuery({
    queryKey: ["me", "assignments", "run", assignment],
    queryFn: () => api.get<MyAssignment[]>("me/assignments"),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const found = mine.data?.find((a) => a.id === assignment);
  if (mine.isLoading) return <GlassPage>{null}</GlassPage>;
  if (mine.isError)
    return (
      <GlassPage>
        <Notice kind="problem">{errorMessage(mine.error)}</Notice>
      </GlassPage>
    );
  // done, cancelled, or never theirs: back to Today, which says what is left
  if (!found)
    return (
      <GlassPage>
        <Notice title={t("empty")}>{t("emptyText")}</Notice>
      </GlassPage>
    );
  return (
    <RunProtocol
      protocolId={found.protocol_id}
      detailPath={`me/assignments/${assignment}/protocol`}
      backHref="/today"
      target={{ assignmentId: assignment }}
      client
      remote={remote}
    />
  );
}

/** The page has no frame of its own shell: until the run starts it is a plain screen. */
function GlassPage({ children }: { children: React.ReactNode }) {
  const text = useTextSize();
  return (
    <GlassRoot text={text}>
      <Screen>
        <BackPill href="/today" />
        {children}
      </Screen>
    </GlassRoot>
  );
}
