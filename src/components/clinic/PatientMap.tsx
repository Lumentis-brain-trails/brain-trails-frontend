"use client";

/**
 * The patient's map on their page: the technical one where the patient's clinic has it
 * (`technical_map`), what was there before everywhere else. The flag is asked for the
 * workspace the patient is in, not the one the reader has open: they can differ.
 */
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import type { AppConfig } from "@/lib/features";
import { inWorkspace } from "@/lib/workspace";
import { TechnicalMap } from "./TechnicalMap";
import styles from "./technicalMap.module.css";

export function PatientMap({
  subjectId,
  workspaceId,
  code,
  fallback,
}: {
  subjectId: string;
  workspaceId: string | null | undefined;
  code?: string;
  fallback: React.ReactNode;
}) {
  const config = useQuery({
    queryKey: ["config", workspaceId],
    queryFn: () =>
      api.get<AppConfig>(inWorkspace("config", { id: workspaceId! })),
    enabled: Boolean(workspaceId),
    staleTime: Infinity,
  });
  if (workspaceId && config.isLoading) return <Skeleton className="h-96" />;
  if (config.data?.features?.technical_map !== true) return fallback;
  return (
    <div className={styles.wide}>
      <TechnicalMap subjectId={subjectId} code={code} />
    </div>
  );
}
