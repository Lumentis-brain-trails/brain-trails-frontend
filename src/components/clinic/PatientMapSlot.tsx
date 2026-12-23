"use client";

/**
 * SLOT: the patient's technical map (plan V6, sprint 7, V6-0004). The branch
 * `feat/v6-map` builds it (`TechnicalMap`, chosen by `PatientMap` from the flags of the
 * patient's own workspace); it takes these same props and belongs here. Until then this
 * is the map there was before: every trail on the person's landscape.
 */
import { useTranslations } from "next-intl";
import { LandscapeSurface } from "@/components/compare/LandscapeSurface";
import { Card, Skeleton } from "@/components/ui";
import { trailHexAt, useChartTheme } from "@/lib/theme";
import { useSubjectLandscape } from "@/lib/therapy";

export function PatientMapSlot({
  subjectId,
}: {
  subjectId: string;
  /** The patient's workspace, whose flags say which map they have. */
  workspaceId: string;
  /** What a printed map carries instead of a name. */
  code: string;
}) {
  const t = useTranslations("therapy.landscape");
  const tMap = useTranslations("clinic.map");
  const theme = useChartTheme();
  const landscape = useSubjectLandscape(subjectId);
  if (landscape.isPending) return <Skeleton className="h-96" />;
  if (!landscape.data) return <Card className="p-4!">{tMap("none")}</Card>;
  const trails = Object.values(landscape.data.trails ?? {});
  return (
    <Card className="p-4!">
      <h2 className="type-heading">{t("title")}</h2>
      <p className="mb-3 text-[14px] text-ink-2">
        {t("intro", { n: trails.length })}
      </p>
      <LandscapeSurface
        landscape={landscape.data}
        height={520}
        title={t("aria")}
        trails={trails.map((trail, i) => ({
          x: trail.x,
          y: trail.y,
          colors: trail.x.map(() =>
            trailHexAt(
              theme.trail,
              trails.length > 1 ? i / (trails.length - 1) : 1
            )
          ),
          // the most recent session stands out; the others are its context
          faint: i < trails.length - 1,
        }))}
      />
    </Card>
  );
}
