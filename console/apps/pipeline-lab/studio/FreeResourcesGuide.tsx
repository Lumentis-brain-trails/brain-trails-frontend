"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button, Select, Textarea, cn } from "@/components/ui";
import { useToast } from "@/components/Toast";
import {
  buildGrantJustification,
  filterGrantPrograms,
  type FreeGrantProgram,
  type GrantKindFilter,
  type GrantProgramId,
  type GrantRegionFilter,
  type GrantRoleFilter,
} from "./lib/freeGrants";
import type { ComputeTargetCreateIn } from "./lib/types";
import { useStudio } from "./StudioContext";

/**
 * Interactive guide helping scientists (PhD students, postdocs, and PIs across Canada,
 * the US, Europe, and worldwide) discover and apply for free academic GPUs, persistent
 * cloud VMs, and multi-TB dataset storage — complete with 1-click auto-drafted technical
 * justification paragraphs tailored to their active Lumentis Studio pipeline.
 */
export function FreeResourcesGuide({
  defaultKind = "all",
  onPickComputeDriver,
}: {
  defaultKind?: GrantKindFilter;
  onPickComputeDriver?: (kind: ComputeTargetCreateIn["kind"]) => void;
}) {
  const t = useTranslations("console.pipelineLab.studio.freeGuide");
  const locale = useLocale();
  const toast = useToast();
  const { experiment } = useStudio();

  const [region, setRegion] = useState<GrantRegionFilter>("all");
  const [role, setRole] = useState<GrantRoleFilter>("student_postdoc");
  const [kind, setKind] = useState<GrantKindFilter>(defaultKind);
  const [includePiSponsored, setIncludePiSponsored] = useState(true);
  const [openJustId, setOpenJustId] = useState<GrantProgramId | null>(null);

  const programs = filterGrantPrograms({
    region,
    role,
    kind,
    includePiSponsored,
  });

  const lang: "en" | "it" = locale.startsWith("it") ? "it" : "en";

  return (
    <div
      data-testid="free-resources-guide"
      className="space-y-4 rounded-2xl border border-hairline-strong bg-surface-2/45 p-4"
    >
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-300">
            {t("badge")}
          </span>
          <h3 className="text-[14px] font-semibold text-ink">{t("title")}</h3>
        </div>
        <p className="mt-1 text-[12px] leading-relaxed text-ink-2">
          {t("subtitle")}
        </p>
      </div>

      {/* 2-Click Eligibility Matcher */}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-[11.5px]">
          <span className="font-medium text-ink-2">{t("regionLabel")}</span>
          <Select
            aria-label={t("regionLabel")}
            value={region}
            onChange={(e) => setRegion(e.target.value as GrantRegionFilter)}
          >
            <option value="all">{t("regions.all")}</option>
            <option value="canada">{t("regions.canada")}</option>
            <option value="us">{t("regions.us")}</option>
            <option value="europe">{t("regions.europe")}</option>
          </Select>
        </label>

        <label className="space-y-1 text-[11.5px]">
          <span className="font-medium text-ink-2">{t("roleLabel")}</span>
          <Select
            aria-label={t("roleLabel")}
            value={role}
            onChange={(e) => setRole(e.target.value as GrantRoleFilter)}
          >
            <option value="student_postdoc">
              {t("roles.student_postdoc")}
            </option>
            <option value="faculty_pi">{t("roles.faculty_pi")}</option>
          </Select>
        </label>

        <label className="space-y-1 text-[11.5px]">
          <span className="font-medium text-ink-2">{t("needLabel")}</span>
          <Select
            aria-label={t("needLabel")}
            value={kind}
            onChange={(e) => setKind(e.target.value as GrantKindFilter)}
          >
            <option value="all">{t("needs.all")}</option>
            <option value="compute">{t("needs.compute")}</option>
            <option value="storage">{t("needs.storage")}</option>
          </Select>
        </label>
      </div>

      {role === "student_postdoc" && (
        <label className="flex items-center gap-2 text-[11.5px] text-ink-2">
          <input
            type="checkbox"
            checked={includePiSponsored}
            onChange={(e) => setIncludePiSponsored(e.target.checked)}
          />
          <span>{t("showPiSponsored")}</span>
        </label>
      )}

      {/* Matched Free Programs List */}
      <ul className="max-h-[26rem] space-y-3 overflow-y-auto pr-1">
        {programs.map((prog: FreeGrantProgram) => {
          const isJustOpen = openJustId === prog.id;
          const justificationText = isJustOpen
            ? buildGrantJustification(experiment, prog.id, lang)
            : "";

          return (
            <li
              key={prog.id}
              className="rounded-xl border border-hairline bg-surface/90 p-3.5 transition-colors hover:border-hairline-strong"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold",
                        prog.scope === "worldwide"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-[var(--trail-b)]/15 text-[var(--trail-b)]"
                      )}
                    >
                      {t(`scopes.${prog.scope}`)}
                    </span>
                    <span className="rounded-full border border-hairline px-2 py-0.5 text-[10px] font-medium text-ink-2">
                      {t(`programs.${prog.id}.speed`)}
                    </span>
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] text-ink-3">
                      {prog.studentCanApplyDirectly
                        ? t("studentDirectBadge")
                        : t("piSubmitBadge")}
                    </span>
                  </div>
                  <h4 className="mt-1.5 text-[13.5px] font-semibold text-ink">
                    {t(`programs.${prog.id}.title`)}
                  </h4>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-ink-2">
                    {t(`programs.${prog.id}.what`)}
                  </p>
                  <p className="mt-1.5 text-[11.5px] text-ink-3">
                    <span className="font-semibold text-ink-2">
                      {t("howToConnectLabel")}
                    </span>{" "}
                    {t(`programs.${prog.id}.steps`)}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <a
                    href={prog.applyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center rounded-full border border-hairline-strong bg-surface-2 px-3 text-[12px] font-medium text-ink transition-colors hover:border-[var(--trail-b)] hover:bg-surface-3"
                  >
                    {t("applyLink")}
                  </a>
                  {prog.connectDriver && onPickComputeDriver && (
                    <Button
                      size="sm"
                      onClick={() => onPickComputeDriver(prog.connectDriver!)}
                    >
                      {t("connectInStudio")}
                    </Button>
                  )}
                </div>
              </div>

              {prog.category === "compute" && (
                <div className="mt-2.5 border-t border-hairline/70 pt-2">
                  <button
                    type="button"
                    onClick={() => setOpenJustId(isJustOpen ? null : prog.id)}
                    className="text-[11.5px] font-medium text-[var(--trail-b)] hover:underline"
                  >
                    {isJustOpen
                      ? t("hideJustification")
                      : t("draftJustification")}
                  </button>

                  {isJustOpen && (
                    <div className="mt-2 space-y-2">
                      <p className="text-[11px] text-ink-3">
                        {t("justificationHint")}
                      </p>
                      <Textarea
                        readOnly
                        rows={4}
                        value={justificationText}
                        className="text-[11.5px] leading-relaxed"
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          void navigator.clipboard?.writeText(
                            justificationText
                          );
                          toast("success", t("copiedJustification"));
                        }}
                      >
                        {t("copyJustification")}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
