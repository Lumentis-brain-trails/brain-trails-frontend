"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Button,
  ErrorBanner,
  Input,
  Segmented,
  Select,
  Spinner,
  Textarea,
  cn,
} from "@/components/ui";
import { useToast } from "@/components/Toast";
import { useErrorText } from "@console/components/useErrorText";
import type {
  LabGraphExperiment,
  ManuscriptOut,
  TemplateOut,
} from "./lib/types";
import {
  callDirectLlm,
  loadLlmSettings,
  SUBSCRIPTION_WEB_TARGETS,
} from "./lib/compass";
import { verifyManuscriptGroundTruth } from "./lib/hallucinationGuard";
import { fileSlug, groundTruthFacts } from "./lib/studio";
import { downloadTextArtifact } from "./lib/svgExport";
import { CopyButton, Panel } from "./shared";
import { useStudio } from "./StudioContext";

/** Headings and paragraphs of the draft, styled without a typography plugin. */
const MD = {
  h1: (p: React.ComponentProps<"h1">) => (
    <h3 className="mt-4 mb-2 text-base font-semibold" {...p} />
  ),
  h2: (p: React.ComponentProps<"h2">) => (
    <h3 className="mt-4 mb-2 text-base font-semibold" {...p} />
  ),
  h3: (p: React.ComponentProps<"h3">) => (
    <h4 className="mt-3 mb-1.5 text-sm font-semibold" {...p} />
  ),
  p: (p: React.ComponentProps<"p">) => (
    <p className="mb-2 text-[14px] leading-relaxed text-ink" {...p} />
  ),
  ul: (p: React.ComponentProps<"ul">) => (
    <ul className="mb-2 list-disc pl-5 text-[14px]" {...p} />
  ),
  table: (p: React.ComponentProps<"table">) => (
    <table className="my-3 text-[13px]" {...p} />
  ),
  th: (p: React.ComponentProps<"th">) => (
    <th className="border-b border-hairline py-1 pr-4 text-left" {...p} />
  ),
  td: (p: React.ComponentProps<"td">) => <td className="py-1 pr-4" {...p} />,
};

type Scope = "all" | "mine" | "shared" | "public";
type Style = "neuroimage" | "jneurosci" | "nature" | "apa";
const STYLES: Style[] = ["neuroimage", "jneurosci", "nature", "apa"];

/** One template card: star, fork onto the canvas, share by email. */
function TemplateCard({ template }: { template: TemplateOut }) {
  const t = useTranslations("console.pipelineLab.studio.community");
  const errorText = useErrorText();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { client, setExperiment, setTab } = useStudio();
  const [shareEmail, setShareEmail] = useState("");
  const [permission, setPermission] = useState<"view" | "edit">("view");
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["studio-templates"] });

  const star = useMutation({
    mutationFn: () =>
      client.post<TemplateOut>(`lab/templates/${template.id}/star`),
    onSuccess: refresh,
  });
  const fork = useMutation({
    mutationFn: () =>
      client.post<TemplateOut>(`lab/templates/${template.id}/fork`),
    onSuccess: (forked) => {
      void refresh();
      setExperiment(forked.config as unknown as LabGraphExperiment);
      setTab("canvas");
      toast("success", t("forked", { title: forked.title }));
    },
  });
  const share = useMutation({
    mutationFn: () =>
      client.post<TemplateOut>(`lab/templates/${template.id}/share`, {
        email: shareEmail.trim(),
        permission,
      }),
    onSuccess: () => {
      setShareEmail("");
      void refresh();
      toast("success", t("sharedWith", { email: shareEmail.trim() }));
    },
  });
  const error = star.error ?? fork.error ?? share.error;
  const tplSteps = Array.isArray(
    (template.config as { steps?: { id?: string; kind?: string }[] })?.steps
  )
    ? ((template.config as { steps: { id: string; kind: string }[] }).steps ??
      [])
    : [];

  return (
    <li className="rounded-xl border border-hairline bg-surface p-4 transition-colors hover:border-hairline-strong">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold">{template.title}</div>
          <div className="mt-0.5 text-[12px] text-ink-2">
            {t("meta", {
              owner: template.owner_email ?? "—",
              visibility: template.visibility,
              forks: template.forks_count,
            })}
          </div>
          {template.description && (
            <p className="mt-2 text-[13px] text-ink">{template.description}</p>
          )}
          {tplSteps.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1 font-mono text-[11px] text-ink-2">
              {tplSteps.slice(0, 6).map((s, idx) => (
                <span
                  key={`${s.id}-${idx}`}
                  className="rounded bg-surface-2 px-1.5 py-0.5"
                >
                  {s.kind}
                </span>
              ))}
            </div>
          )}
          <div className="mt-2 flex flex-wrap gap-1">
            {template.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-ink"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => star.mutate()}
            aria-pressed={template.starred_by_me}
            className={cn(
              template.starred_by_me && "border-amber-400 text-amber-300"
            )}
          >
            {t("star", { n: template.stars_count })}
          </Button>
          <Button
            size="sm"
            onClick={() => fork.mutate()}
            disabled={fork.isPending}
          >
            {t("fork")}
          </Button>
        </div>
      </div>
      {template.access === "owner" && (
        <div className="mt-3 flex gap-2">
          <Input
            className="h-8 text-[13px]"
            type="email"
            placeholder={t("shareEmail")}
            value={shareEmail}
            onChange={(e) => setShareEmail(e.target.value)}
          />
          <Select
            className="h-8 w-40 text-[13px]"
            value={permission}
            onChange={(e) => setPermission(e.target.value as "view" | "edit")}
          >
            <option value="view">{t("view")}</option>
            <option value="edit">{t("edit")}</option>
          </Select>
          <Button
            variant="secondary"
            size="sm"
            disabled={!shareEmail.trim() || share.isPending}
            onClick={() => share.mutate()}
          >
            {t("share")}
          </Button>
        </div>
      )}
      {error && (
        <div className="mt-3">
          <ErrorBanner message={errorText(error)} />
        </div>
      )}
    </li>
  );
}

/** Community gallery: every template the caller may see, by scope and tag. */
function Gallery() {
  const t = useTranslations("console.pipelineLab.studio.community");
  const errorText = useErrorText();
  const { client, env } = useStudio();
  const [scope, setScope] = useState<Scope>("all");
  const [tag, setTag] = useState("");
  const templates = useQuery({
    queryKey: ["studio-templates", env, scope],
    queryFn: () => client.get<TemplateOut[]>(`lab/templates?scope=${scope}`),
    enabled: env !== null,
  });
  const shown = (templates.data ?? []).filter(
    (tpl) => !tag.trim() || tpl.tags.includes(tag.trim().toLowerCase())
  );
  return (
    <Panel title={t("galleryTitle")}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          label={t("scope")}
          value={scope}
          onChange={setScope}
          options={(["all", "mine", "shared", "public"] as const).map((s) => ({
            value: s,
            label: t(`scopes.${s}`),
          }))}
        />
        <Input
          className="h-8 w-48 text-[13px]"
          placeholder={t("tagFilter")}
          value={tag}
          onChange={(e) => setTag(e.target.value)}
        />
      </div>
      {templates.isPending && env !== null && <Spinner />}
      {templates.error && <ErrorBanner message={errorText(templates.error)} />}
      {templates.data && shown.length === 0 && (
        <p className="text-[13px] text-ink-2">{t("empty")}</p>
      )}
      <ul className="space-y-3">
        {shown.map((tpl) => (
          <TemplateCard key={tpl.id} template={tpl} />
        ))}
      </ul>
    </Panel>
  );
}

/**
 * Paper Methods & Results studio for the selected run: a grounded draft from the backend in
 * the chosen journal style, its LaTeX and BibTeX, a hand-off to a personal chat
 * subscription or the researcher's own model for polishing, and the numeric hallucination
 * guard over whatever polished text comes back.
 */
function ManuscriptStudio() {
  const t = useTranslations("console.pipelineLab.studio.manuscript");
  const errorText = useErrorText();
  const { client, env, run } = useStudio();
  const [style, setStyle] = useState<Style>("neuroimage");
  const [polished, setPolished] = useState("");
  const done = run?.status === "done";

  const manuscript = useQuery({
    queryKey: ["studio-manuscript", env, run?.id, style],
    queryFn: () =>
      client.get<ManuscriptOut>(
        `lab/runs/${run?.id}/manuscript?style=${style}`
      ),
    enabled: env !== null && done && Boolean(run?.id),
  });

  const polish = useMutation({
    mutationFn: async (m: ManuscriptOut) => {
      const settings = loadLlmSettings(window.localStorage);
      return callDirectLlm(
        settings,
        m.subscription_prompt,
        `${m.methods_markdown}\n\n${m.results_markdown}`
      );
    },
    onSuccess: setPolished,
  });

  const facts = useMemo(
    () => groundTruthFacts(manuscript.data?.ground_truth ?? []),
    [manuscript.data]
  );
  const report = useMemo(
    () =>
      polished.trim() ? verifyManuscriptGroundTruth(polished, facts) : null,
    [polished, facts]
  );

  if (!done) {
    return (
      <Panel title={t("title")}>
        <p className="text-[13px] text-ink-2">{t("needsRun")}</p>
      </Panel>
    );
  }
  const m = manuscript.data;
  const base = fileSlug(run?.title ?? "manuscript");

  return (
    <Panel
      title={t("title")}
      action={
        <Select
          className="h-8 w-56 text-[13px]"
          value={style}
          onChange={(e) => setStyle(e.target.value as Style)}
        >
          {STYLES.map((s) => (
            <option key={s} value={s}>
              {t(`styles.${s}`)}
            </option>
          ))}
        </Select>
      }
    >
      {manuscript.isPending && <Spinner />}
      {manuscript.error && (
        <ErrorBanner message={errorText(manuscript.error)} />
      )}
      {m && (
        <div className="space-y-5">
          <p className="text-[12px] text-ink-2">{m.style_description}</p>
          {facts.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {facts.slice(0, 8).map((f) => (
                <span
                  key={f.label}
                  className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] text-emerald-300"
                >
                  {`${f.label}: ${f.value}`}
                </span>
              ))}
            </div>
          )}
          <article className="max-w-none rounded-xl border border-hairline bg-surface p-4">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={MD}>
              {m.methods_markdown}
            </ReactMarkdown>
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={MD}>
              {m.results_markdown}
            </ReactMarkdown>
          </article>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={m.latex_document} label={t("copyLatex")} />
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                downloadTextArtifact(`${base}.tex`, m.latex_document)
              }
            >
              {t("downloadTex")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => downloadTextArtifact(`${base}.bib`, m.bibtex)}
            >
              {t("downloadBib")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                downloadTextArtifact(
                  `${base}.md`,
                  `${m.methods_markdown}\n\n${m.results_markdown}`,
                  "text/markdown;charset=utf-8"
                )
              }
            >
              {t("downloadMd")}
            </Button>
          </div>

          <div className="border-t border-hairline pt-4">
            <div className="text-[13px] font-semibold">{t("polishTitle")}</div>
            <p className="mt-1 text-[12px] text-ink-2">{t("polishIntro")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <CopyButton
                text={m.subscription_prompt}
                label={t("copyPrompt")}
              />
              {SUBSCRIPTION_WEB_TARGETS.map((target) => (
                <a
                  key={target.id}
                  href={target.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex h-8 items-center rounded-full border border-hairline-strong px-3.5 text-[13px] hover:bg-surface-2"
                >
                  {target.name}
                </a>
              ))}
              <Button
                variant="secondary"
                size="sm"
                disabled={polish.isPending}
                onClick={() => polish.mutate(m)}
              >
                {polish.isPending && <Spinner />}
                {t("polishOwn")}
              </Button>
            </div>
            {polish.error && (
              <div className="mt-3">
                <ErrorBanner message={errorText(polish.error)} />
              </div>
            )}
            <Textarea
              className="mt-3 text-[13px]"
              rows={8}
              placeholder={t("pastePolished")}
              value={polished}
              onChange={(e) => setPolished(e.target.value)}
            />
            {report && (
              <div
                className={cn(
                  "mt-3 rounded-xl border p-3 text-[13px]",
                  report.allVerified
                    ? "border-emerald-400/30 bg-emerald-400/10"
                    : "border-amber-400/30 bg-amber-400/10"
                )}
              >
                <div className="font-semibold">
                  {report.allVerified
                    ? t("guardOk", { n: report.verifiedCount })
                    : t("guardMissing", {
                        missing: report.missingCount,
                        total: report.items.length,
                        pct: Math.round(report.scorePct),
                      })}
                </div>
                {!report.allVerified && (
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[12px]">
                    {report.items
                      .filter((i) => i.status === "missing")
                      .map((i) => (
                        <li key={i.label}>
                          {t("guardItem", {
                            label: i.label,
                            value: i.expected,
                          })}
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </Panel>
  );
}

/** Paper & Share workspace tab: focuses on your experiment's manuscript draft first, with community templates on toggle. */
export function CommunityTab() {
  const t = useTranslations("console.pipelineLab.studio.community");
  const [section, setSection] = useState<"manuscript" | "gallery">(
    "manuscript"
  );
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="inline-flex rounded-full border border-hairline bg-surface-2/80 p-1 backdrop-blur-md">
        <button
          type="button"
          onClick={() => setSection("manuscript")}
          className={cn(
            "rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-all",
            section === "manuscript"
              ? "bg-surface text-ink shadow-xs ring-1 ring-[var(--trail-b)]/40"
              : "text-ink-2 hover:text-ink"
          )}
        >
          {t("viewManuscript")}
        </button>
        <button
          type="button"
          onClick={() => setSection("gallery")}
          className={cn(
            "rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-all",
            section === "gallery"
              ? "bg-surface text-ink shadow-xs ring-1 ring-[var(--trail-b)]/40"
              : "text-ink-2 hover:text-ink"
          )}
        >
          {t("viewGallery")}
        </button>
      </div>
      {section === "manuscript" ? <ManuscriptStudio /> : <Gallery />}
    </div>
  );
}
