"use client";

/**
 * A patient's own results, when their carer shares them in full (backend T6,
 * `share_results = full`): the trail of one of their sessions. The API answers only
 * while that level holds (`subject#reader`); otherwise the page says it is not shared.
 * A recording still being analysed, or a call that failed, says that instead.
 * The carers' notes are never part of it.
 */

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { use } from "react";
import { TrailPlot } from "@/components/TrailPlot";
import { Notice, Panel, SkyHeader } from "@/components/glass";
import { WayBack } from "@/components/me/WayBack";
import { AppScreen } from "@/components/shell/GlassShell";
import { api } from "@/lib/api";
import { resultsUnavailable } from "@/lib/therapy";
import type { Analysis } from "@/lib/types";

export default function MyResultsPage({
  params,
}: {
  params: Promise<{ recording: string }>;
}) {
  const { recording } = use(params);
  const t = useTranslations("therapy.results");
  const analysis = useQuery({
    queryKey: ["me", "results", recording],
    queryFn: () => api.get<Analysis>(`recordings/${recording}/analysis`),
    retry: false,
  });
  return (
    <AppScreen horizon={190} inner>
      <WayBack href="/account/sessions" />
      <SkyHeader title={t("title")} />
      {analysis.isError && (
        <Notice>{t(resultsUnavailable(analysis.error))}</Notice>
      )}
      {analysis.data && (
        <Panel solid tone="strong">
          <TrailPlot analysis={analysis.data} height={400} />
        </Panel>
      )}
    </AppScreen>
  );
}
