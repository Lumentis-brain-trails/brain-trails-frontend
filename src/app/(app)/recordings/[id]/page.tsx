"use client";

/**
 * A recording: the page you land on, and the only one there is for reading it back.
 *
 * A finished recording opens on the comparison view - two blocks of its protocol side
 * by side, each with its trail, what was on screen, and the rows the reader chooses
 * (`components/compare/CompareView`). The review page and the NeuroMetrics page it
 * replaces now redirect here. A recording without protocol blocks shows its whole trail
 * instead, a live one its trail as it grows, and one still processing says so.
 *
 * Everything else a recording page used to lead with - the raw signal, how the trail
 * was computed, reprocessing, the raw file - is still here, below the comparison, for
 * whoever wants it.
 *
 * What is read back is stored English: the session's title, the plan's labels and
 * instructions, the block rows. When the session ran an official protocol they are
 * shown in the reader's language instead (`lib/protocol/official.ts`), by block id.
 */
import { useWorkspaceConfig } from "@/lib/workspace";
import { SessionInWords } from "@/components/therapy/SessionInWords";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useFormatLocale } from "@/i18n/formatLocale";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useMemo, useState } from "react";
import { ApiRequestError, api } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import type { components } from "@/lib/api-types";
import type { BandSeries } from "@/components/compare/MetricCell";
import { CompareView, type PlanStep } from "@/components/compare/CompareView";
import { formatDuration } from "@/lib/format";
import type { BlockMetrics } from "@/lib/compare/rows";
import type { WireEvent } from "@/lib/protocol/marker";
import { useOfficialTexts, useSessionProtocol } from "@/lib/protocol/official";
import {
  mediaTimeAt,
  mediaWindows,
  parseTimeline,
  runBlocks,
} from "@/lib/review/timeline";
import { taskName } from "@/lib/types";
import type { Analysis, Recording } from "@/lib/types";
import { Sheet } from "@/components/Sheet";
import type { ApplicationData } from "@/components/account/BetaCard";
import { BetaPrompt } from "@/components/account/BetaPrompt";
import { SignalPreview } from "@/components/SignalPreview";
import { RoundsCard } from "@/components/neurofeedback/RoundsCard";
import { StatusBadge } from "@/components/StatusBadge";
import { TrailPlot } from "@/components/TrailPlot";
import {
  Button,
  Card,
  ErrorBanner,
  Icon,
  KeyValue,
  SectionTitle,
  Skeleton,
  Spinner,
} from "@/components/ui";
import { useToast } from "@/components/Toast";

type SessionDetail = components["schemas"]["SessionOut"];
type MediaLinks = components["schemas"]["MediaLinks"];
type Features = components["schemas"]["FeaturesOut"];

/** How many points a band line across the session is worth. */
const MAX_POINTS = 600;

export default function RecordingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const queryClient = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  const tr = useTranslations("compare");
  const t = useTranslations("recordings");
  const locale = useFormatLocale();
  const errorMessage = useErrorMessage();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const recording = useQuery({
    queryKey: ["recording", id],
    queryFn: () => api.get<Recording>(`recordings/${id}`),
    refetchInterval: (query) => {
      const s = query.state.data?.status;
      return s === "uploaded" || s === "processing" ? 2000 : false;
    },
  });

  const rec = recording.data;
  const done = rec?.status === "done";
  const isLive = rec?.source === "stream" && rec?.status === "processing";
  const sessionId = rec?.session_id ?? null;

  const analysis = useQuery({
    queryKey: ["analysis", id, rec?.status],
    queryFn: () => api.get<Analysis>(`recordings/${id}/analysis`),
    enabled: done || isLive,
    refetchInterval: isLive ? 1500 : false,
    retry: isLive,
  });
  const blocks = useQuery({
    queryKey: ["blocks", id],
    queryFn: () => api.get<BlockMetrics[]>(`recordings/${id}/blocks`),
    enabled: done,
    retry: false,
  });
  const therapyOn = useWorkspaceConfig().data?.features?.therapy === true;
  const session = useQuery({
    queryKey: ["session", sessionId],
    queryFn: () => api.get<SessionDetail>(`sessions/${sessionId}`),
    enabled: done && sessionId !== null,
  });
  const links = useQuery({
    queryKey: ["session", sessionId, "media"],
    queryFn: () => api.get<MediaLinks>(`sessions/${sessionId}/media-urls`),
    enabled: done && sessionId !== null,
  });
  // `downsample` folds every k windows into one: one window a second, so k keeps a band
  // line at about MAX_POINTS whatever the length.
  const fold = Math.max(1, Math.ceil((rec?.duration_s ?? 0) / MAX_POINTS));
  const features = useQuery({
    queryKey: ["features", id, fold],
    queryFn: () =>
      api.get<Features>(`recordings/${id}/features?downsample=${fold}`),
    enabled: done,
    retry: false,
  });
  // The stored timeline is a presigned object, not an API route: fetch it directly.
  const timeline = useQuery({
    queryKey: ["timeline", session.data?.events_url],
    queryFn: async () => {
      const url = session.data?.events_url;
      if (!url) return [] as WireEvent[];
      return parseTimeline(await (await fetch(url)).text());
    },
    enabled: Boolean(session.data?.events_url),
    staleTime: Infinity,
  });

  // Null unless the session ran an official protocol; undefined while that is unknown.
  const official = useOfficialTexts();
  const ran = useSessionProtocol(session.data?.protocol_id);
  const slug = ran?.slug ?? null;

  const events = useMemo(() => timeline.data ?? [], [timeline.data]);
  const plan = session.data?.resolved_plan as
    | { steps?: (PlanStep & { id: string; block?: { block_id?: string } })[] }
    | null
    | undefined;
  const steps = useMemo(() => {
    const out: Record<string, PlanStep> = {};
    for (const step of plan?.steps ?? []) {
      const blockId = step.block?.block_id;
      if (blockId && !(blockId in out))
        out[blockId] = official.step(slug, step);
    }
    return out;
  }, [official, plan, slug]);
  const windows = useMemo(
    () => mediaWindows(events, runBlocks(events, plan)),
    [events, plan]
  );
  const videoAt = useCallback(
    (time: number) => {
      const at = mediaTimeAt(windows, time);
      const media = at?.mediaId ? links.data?.media[at.mediaId] : undefined;
      return at && media?.url
        ? { url: media.url, poster: media.poster_url, time: at.mediaTime }
        : null;
    },
    [links.data, windows]
  );
  const bands = useMemo(() => bandSeries(features.data), [features.data]);

  // Same query as the account page, so applying there is seen here without a refetch.
  const application = useQuery({
    queryKey: ["me-application"],
    queryFn: () => api.get<ApplicationData>("auth/me/application"),
    retry: false,
  });

  const reprocess = useMutation({
    mutationFn: (cleaner: string) =>
      api.post(`recordings/${id}/reprocess`, { cleaner }),
    onSuccess: () => {
      toast("success", t("report.toasts.reprocessing"));
      queryClient.invalidateQueries({ queryKey: ["recording", id] });
    },
    onError: (e) =>
      toast(
        "error",
        e instanceof ApiRequestError
          ? errorMessage(e)
          : t("report.toasts.requestFailed")
      ),
  });

  const remove = useMutation({
    mutationFn: () => api.delete(`recordings/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["recordings"] });
      toast("success", t("report.toasts.deleted"));
      router.push("/recordings");
    },
    onError: (e) => {
      setConfirmDelete(false);
      toast(
        "error",
        e instanceof ApiRequestError
          ? errorMessage(e)
          : t("report.toasts.deleteFailed")
      );
    },
  });

  const busy =
    rec &&
    !isLive &&
    (rec.status === "uploaded" || rec.status === "processing");
  const a = analysis.data;
  const rows = useMemo(
    () =>
      (blocks.data ?? []).map((block) => {
        if (!block.label) return block;
        const label = official.blockLabel(slug, block.block_id, block.label);
        return label === block.label ? block : { ...block, label };
      }),
    [blocks.data, official, slug]
  );
  const comparing = done && a && a.points.length >= 2 && rows.length > 0;
  const loadingComparison =
    done &&
    (analysis.isLoading ||
      blocks.isLoading ||
      session.isLoading ||
      ran === undefined);
  // A run is named after its protocol, and so is its recording: a title that still is
  // the official protocol's, word for word, reads in the reader's language. One the
  // person changed is theirs.
  const named = (title: string) =>
    ran && title === ran.title ? official.title(ran.slug, title) : title;
  const protocol =
    (session.data ? named(session.data.title) : null) ??
    (rec?.task_label ? taskName(t, rec.task_label) : null) ??
    t("report.noProtocol");

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <Link
        href="/recordings"
        className="type-caption inline-flex items-center gap-1 font-medium text-accent hover:underline"
      >
        <Icon name="back" className="h-3.5 w-3.5" /> {t("report.back")}
      </Link>
      <header className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          {rec ? (
            <h1 className="type-title truncate">{named(rec.title)}</h1>
          ) : (
            <Skeleton className="h-9 w-64" />
          )}
          <p className="mt-2 text-ink-2">
            {rec
              ? t("report.subtitle", {
                  protocol,
                  duration: formatDuration(rec.duration_s),
                  date: new Date(rec.created_at).toLocaleString(locale, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }),
                })
              : protocol}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {isLive && (
            <span className="inline-flex items-center gap-2 rounded-full bg-danger-soft px-3 py-1 text-[12px] font-semibold tracking-wide text-danger">
              <span
                className="relative h-2 w-2 rounded-full bg-danger"
                data-motion="status"
              >
                <span className="ping absolute inset-0 text-danger" />
              </span>
              {t("report.live")}
            </span>
          )}
          {rec && <StatusBadge status={rec.status} />}
        </div>
      </header>

      {/* the therapy edition's plain words first; the full metrics follow (T6) */}
      {therapyOn && session.data?.subject_id && sessionId && (
        <SessionInWords
          subjectId={session.data.subject_id}
          sessionId={sessionId}
        />
      )}

      {busy && (
        <Card className="enter-up mb-6 flex items-center gap-4">
          <Spinner className="text-accent" />
          <div>
            <p className="font-medium">{t("report.processing.title")}</p>
            <p className="type-caption text-ink-3">
              {rec.job && rec.job.attempts > 1
                ? t("report.processing.textAttempt", { n: rec.job.attempts })
                : t("report.processing.text")}
            </p>
          </div>
        </Card>
      )}

      {rec?.status === "empty" && (
        <div className="mb-6">
          <ErrorBanner message={t("report.empty")} />
        </div>
      )}
      {rec?.status === "capturing" && (
        <div className="mb-6">
          <ErrorBanner message={t("report.capturing")} />
        </div>
      )}
      {rec?.status === "failed" && (
        <Card className="enter-up mb-6 space-y-4">
          <ErrorBanner message={t("report.failed")} />
          {rec.job?.error && (
            <pre className="max-h-40 overflow-auto rounded-[var(--radius-control)] bg-surface-2 p-3 font-mono text-[12px] text-ink-2">
              {rec.job.error.slice(0, 800)}
            </pre>
          )}
          <Button
            onClick={() => reprocess.mutate("classic")}
            disabled={reprocess.isPending}
          >
            {t("report.retry")}
          </Button>
        </Card>
      )}

      {loadingComparison && <Skeleton className="h-[520px]" />}

      {comparing && (
        <CompareView
          recordingId={id}
          analysis={a}
          blocks={rows}
          events={events}
          steps={steps}
          bands={bands}
          videoAt={videoAt}
        />
      )}

      {done && <RoundsCard recordingId={id} />}

      {(isLive || (done && !loadingComparison && !comparing)) && (
        <section className="space-y-3">
          {done && <p className="text-ink-2">{tr("noBlocks")}</p>}
          <Card className="p-3 sm:p-4">
            {a && a.points.length >= 2 ? (
              <TrailPlot analysis={a} />
            ) : (
              <p className="flex h-[460px] items-center justify-center text-ink-3">
                {t("report.waiting")}
              </p>
            )}
          </Card>
        </section>
      )}

      {done && (
        <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_300px]">
          <details
            open={events.some((e) => e.type.startsWith("artefact_"))}
            className="group"
          >
            <summary className="type-caption cursor-pointer px-1 font-medium text-ink-3 hover:text-ink">
              {t("report.details.summary")}
            </summary>
            <div className="mt-3 space-y-4">
              {rec?.duration_s ? (
                <Card>
                  <SignalPreview
                    recordingId={id}
                    durationS={rec.duration_s}
                    defaultStage={
                      events.some((e) => e.type.startsWith("artefact_"))
                        ? "overlay"
                        : "clean"
                    }
                    events={events}
                  />
                </Card>
              ) : null}
              {a && (
                <Card inset>
                  <KeyValue
                    label={t("report.details.cleaner")}
                    value={a.cleaner_name}
                  />
                  <KeyValue
                    label={t("report.details.embedder")}
                    value={a.embedder_name}
                  />
                  <KeyValue
                    label={t("report.details.window")}
                    value={`${a.window_s} s`}
                  />
                  <KeyValue
                    label={t("report.details.step")}
                    value={`${a.step_s} s`}
                  />
                  <KeyValue
                    label={t("report.details.points")}
                    value={a.points.length}
                  />
                  {a.landscape && (
                    <KeyValue
                      label={t("report.details.regions")}
                      value={a.landscape.n_nodes}
                    />
                  )}
                </Card>
              )}
            </div>
          </details>

          <section>
            <SectionTitle>{t("report.actions.title")}</SectionTitle>
            <Card inset>
              <ActionRow
                label={t("report.actions.reprocessClassic")}
                onClick={() => reprocess.mutate("classic")}
                disabled={reprocess.isPending}
              />
              <ActionRow
                label={t("report.actions.reprocessRaw")}
                onClick={() => reprocess.mutate("identity")}
                disabled={reprocess.isPending}
              />
              <ActionRow
                label={t("report.actions.download")}
                icon="download"
                onClick={async () => {
                  const { url } = await api.get<{ url: string }>(
                    `recordings/${id}/download`
                  );
                  window.open(url, "_blank");
                }}
              />
              <ActionRow
                label={t("report.actions.delete")}
                icon="trash"
                tone="danger"
                onClick={() => setConfirmDelete(true)}
              />
            </Card>
          </section>
        </div>
      )}

      {/* last in the report: the beta question waits until it has been read to the end */}
      {done && <BetaPrompt wantsBeta={application.data?.wants_beta ?? null} />}

      {confirmDelete && (
        <Sheet
          title={t("report.delete.title")}
          onClose={() => setConfirmDelete(false)}
        >
          <p className="text-ink-2">{t("report.delete.text")}</p>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              {t("report.delete.keep")}
            </Button>
            <Button
              variant="danger"
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
            >
              {remove.isPending
                ? t("report.delete.deleting")
                : t("report.delete.confirm")}
            </Button>
          </div>
        </Sheet>
      )}
    </main>
  );
}

/** Each band's relative power across the session, the channels averaged per window. */
function bandSeries(
  features: Features | undefined
): Record<string, BandSeries> | null {
  if (!features) return null;
  const out: Record<string, BandSeries> = {};
  for (const [name, perWindow] of Object.entries(features.bands_rel)) {
    out[name] = {
      t: features.t,
      values: perWindow.map((channels) =>
        channels.length
          ? channels.reduce((sum, v) => sum + v, 0) / channels.length
          : 0
      ),
    };
  }
  return out;
}

function ActionRow({
  label,
  onClick,
  disabled,
  icon = "chevron",
  tone = "default",
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  icon?: "chevron" | "download" | "trash";
  tone?: "default" | "danger";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`pressable flex w-full items-center justify-between gap-3 border-b border-hairline px-5 py-3.5 text-left text-[15px] last:border-b-0 hover:bg-surface-2 disabled:opacity-50 ${
        tone === "danger" ? "text-danger" : "text-ink"
      }`}
    >
      {label}
      <Icon name={icon} className="text-ink-3" />
    </button>
  );
}
