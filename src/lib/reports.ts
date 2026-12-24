/**
 * The statistical report and the associations of a patient (plan V6, sprint 8; backend
 * `app/routers/reports.py`, V6-0002), behind `statistical_report`.
 *
 * A report is made by the worker: asked for, it is `queued` until it is `ready`. Its
 * files are never linked in advance, because a link lasts five minutes and every one is
 * audited as a download: it is asked for on the click.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";

export type Associations = components["schemas"]["AssociationsOut"];
export type Association = components["schemas"]["AssociationOut"];
export type Report = components["schemas"]["ReportOut"];
export type ReportFile = components["schemas"]["ReportFileOut"];
export type ReportIn = components["schemas"]["ReportIn"];
type ReportLink = components["schemas"]["ReportLinkOut"];

export const WITHDRAW_REASONS = [
  "mistake",
  "wrong_patient",
  "patient_asked",
  "other",
] as const;
export type WithdrawReason = (typeof WITHDRAW_REASONS)[number];

/** How often a report being written is asked about. It takes minutes, not seconds. */
export const POLL_MS = 15_000;

export function useAssociations(subjectId: string, enabled = true) {
  return useQuery({
    queryKey: ["subject", subjectId, "associations"],
    queryFn: () => api.get<Associations>(`subjects/${subjectId}/associations`),
    enabled,
  });
}

const reportsKey = (subjectId: string) =>
  ["subject", subjectId, "reports"] as const;

/** Every report, newest first. Asked again only while one is being written. */
export function useReports(subjectId: string) {
  return useQuery({
    queryKey: reportsKey(subjectId),
    queryFn: () => api.get<Report[]>(`subjects/${subjectId}/reports`),
    refetchInterval: (query) =>
      query.state.data?.some((r) => r.state === "queued") ? POLL_MS : false,
  });
}

function useReportMutation<V>(
  subjectId: string,
  mutationFn: (variables: V) => Promise<Report>
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: reportsKey(subjectId) }),
  });
}

export function useCreateReport(subjectId: string) {
  return useReportMutation(subjectId, (body: Partial<ReportIn>) =>
    api.post<Report>(`subjects/${subjectId}/reports`, body)
  );
}

export function useWithdrawReport(subjectId: string) {
  return useReportMutation(
    subjectId,
    ({ id, reason }: { id: string; reason: WithdrawReason }) =>
      api.post<Report>(`subjects/${subjectId}/reports/${id}/withdraw`, {
        reason,
      })
  );
}

/** Fetch a file's link and go there: storage answers with the file, the page stays. */
export function useReportDownload(subjectId: string) {
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const path = name.split("/").map(encodeURIComponent).join("/");
      const { url } = await api.get<ReportLink>(
        `subjects/${subjectId}/reports/${id}/files/${path}`
      );
      const link = document.createElement("a");
      link.href = url;
      // a PDF opens beside the page, anything else is saved by the browser
      link.target = "_blank";
      link.rel = "noopener";
      link.download = name.split("/").pop() ?? name;
      link.click();
    },
  });
}

/** The report's own files first, then the signal's, session by session. */
export function splitFiles(files: readonly ReportFile[]): {
  documents: ReportFile[];
  signals: ReportFile[];
} {
  const session = (f: ReportFile) =>
    Number(/^signal\/(\d+)-/.exec(f.name)?.[1] ?? 0);
  const order = [
    "report.pdf",
    "sessions.csv",
    "trials.csv",
    "dictionary.csv",
    "report.json",
  ];
  const rank = (f: ReportFile) =>
    (order.indexOf(f.name) + order.length + 1) % (order.length + 1);
  return {
    documents: files
      .filter((f) => !f.name.startsWith("signal/"))
      .sort((a, b) => rank(a) - rank(b)),
    signals: files
      .filter((f) => f.name.startsWith("signal/"))
      .sort((a, b) => session(a) - session(b) || (a.name < b.name ? 1 : -1)),
  };
}
