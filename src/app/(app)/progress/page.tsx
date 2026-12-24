"use client";

/**
 * How it is going (plan V6, sprint 3, gap L15): a sentence per area, one of three, and
 * the monthly check. No number, no comparison, never better or worse.
 */
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Character } from "@/components/cast/Character";
import { GameCoin } from "@/components/coins/GameCoin";
import { isGameSlug } from "@/components/coins/games";
import {
  BigButton,
  Card,
  ListRow,
  Notice,
  Panel,
  Rows,
  SectionTitle,
  SkyHeader,
} from "@/components/glass";
import { useIslandDoor } from "@/components/island/useIslandDoor";
import { AppScreen } from "@/components/shell/GlassShell";
import { ApiRequestError } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { localized, useExercises } from "@/lib/exercises/catalogue";
import { useCompanion } from "@/lib/me";
import {
  type Area,
  type Progress,
  useProgress,
  useSkipCheck,
} from "@/lib/progress";
import { useTrainingScreens } from "@/lib/programs";

export default function ProgressPage() {
  const t = useTranslations("app.progress");
  const errorMessage = useErrorMessage();
  const tIsland = useTranslations("island");
  const companion = useCompanion();
  const island = useIslandDoor();
  const router = useRouter();
  const on = useTrainingScreens();
  const progress = useProgress(on === true);
  const refused =
    progress.error instanceof ApiRequestError ? progress.error.status : null;
  // Free has no such page: an old link leads to Today
  const none = on === false || refused === 403;
  useEffect(() => {
    if (none) router.replace("/today");
  }, [none, router]);
  if (none) return null;
  return (
    <AppScreen horizon={260}>
      <SkyHeader
        title={t("title")}
        below={t("intro")}
        figure={<Character who={companion} pose="explain" size={176} />}
        height={170}
      />
      {refused === 404 && <Notice>{t("waiting")}</Notice>}
      {progress.isError && refused !== 404 && (
        <Notice kind="problem">{errorMessage(progress.error)}</Notice>
      )}
      {progress.data?.check.due && <Check check={progress.data.check} />}
      {progress.data?.areas.length === 0 && <Notice>{t("none")}</Notice>}
      {progress.data?.areas.map((area) => (
        <AreaCard key={`${area.domain}-${area.exercise}`} area={area} />
      ))}
      {island && (
        <Rows>
          <ListRow title={tIsland("title")} href="/island" />
        </Rows>
      )}
    </AppScreen>
  );
}

function AreaCard({ area }: { area: Area }) {
  const t = useTranslations("app.progress");
  const tArea = useTranslations("glass.area");
  const locale = useLocale();
  const cards = useExercises().data;
  const game =
    localized(cards?.find((c) => c.slug === area.exercise)?.title, locale) ||
    area.exercise;
  return (
    <Card
      art={<GameCoin slug={area.exercise} size={72} />}
      title={isGameSlug(area.exercise) ? tArea(area.exercise) : game}
      sub={t(`state.${area.state}`)}
    />
  );
}

/** Offered once a month, as easy to leave as to take. */
function Check({ check }: { check: Progress["check"] }) {
  const t = useTranslations("app.progress.check");
  const errorMessage = useErrorMessage();
  const skip = useSkipCheck();
  return (
    <Panel as="section" tone="sun" className="flex flex-col gap-3">
      <SectionTitle note={t("minutes", { minutes: check.minutes })}>
        {t("title")}
      </SectionTitle>
      <p className="g-body m-0">{t("text")}</p>
      <BigButton icon="play" href="/progress/check">
        {t("start")}
      </BigButton>
      <BigButton
        kind="quiet"
        onClick={() => skip.mutate()}
        disabled={skip.isPending}
      >
        {t("skip")}
      </BigButton>
      {skip.isError && (
        <p role="alert" className="g-small m-0">
          {errorMessage(skip.error)}
        </p>
      )}
    </Panel>
  );
}
