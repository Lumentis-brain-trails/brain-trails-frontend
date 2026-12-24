"use client";

/**
 * How it is going (plan V6, sprint 3, gap L15): a sentence per area, one of three, and
 * the monthly check. No number, no comparison, never better or worse.
 *
 * Compact, as the phone app's `ProgressScreen`: the areas are rows in one panel, so all
 * of them are read without scrolling, and the monthly round's two buttons stand side by
 * side, as easy to leave as to take.
 */
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { GameCoin } from "@/components/coins/GameCoin";
import { isGameSlug } from "@/components/coins/games";
import {
  BigButton,
  ListRow,
  Notice,
  Panel,
  Rows,
  SkyHeader,
} from "@/components/glass";
import { useIslandDoor } from "@/components/island/useIslandDoor";
import { AppScreen } from "@/components/shell/GlassShell";
import { ApiRequestError } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { localized, useExercises } from "@/lib/exercises/catalogue";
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
    <AppScreen horizon={170} className="g-fit">
      <SkyHeader title={t("title")} below={t("intro")} />
      {refused === 404 && <Notice>{t("waiting")}</Notice>}
      {progress.isError && refused !== 404 && (
        <Notice kind="problem">{errorMessage(progress.error)}</Notice>
      )}
      {progress.data?.check.due && <Check check={progress.data.check} />}
      {progress.data?.areas.length === 0 && <Notice>{t("none")}</Notice>}
      {progress.data && progress.data.areas.length > 0 && (
        // one panel, a line per area: all of them are in sight, with the monthly
        // round above them too. The panel's edge and the coin give the sentence the
        // width to stay on one line on a phone.
        <Panel
          as="ul"
          tone="strong"
          pad={false}
          className="m-0 flex list-none flex-col gap-2 p-3.5"
        >
          {progress.data.areas.map((area) => (
            <AreaRow key={`${area.domain}-${area.exercise}`} area={area} />
          ))}
        </Panel>
      )}
      {island && (
        <Rows>
          <ListRow title={tIsland("title")} href="/island" />
        </Rows>
      )}
    </AppScreen>
  );
}

function AreaRow({ area }: { area: Area }) {
  const t = useTranslations("app.progress");
  const tArea = useTranslations("glass.area");
  const locale = useLocale();
  const cards = useExercises().data;
  const game =
    localized(cards?.find((c) => c.slug === area.exercise)?.title, locale) ||
    area.exercise;
  return (
    <li className="flex items-center gap-2.5">
      <GameCoin slug={area.exercise} size={40} />
      <div className="min-w-0 flex-1">
        <b className="g-body block">
          {isGameSlug(area.exercise) ? tArea(area.exercise) : game}
        </b>
        <span className="g-small">{t(`state.${area.state}`)}</span>
      </div>
    </li>
  );
}

/** Offered once a month, as easy to leave as to take. */
function Check({ check }: { check: Progress["check"] }) {
  const t = useTranslations("app.progress.check");
  const errorMessage = useErrorMessage();
  const skip = useSkipCheck();
  return (
    <Panel as="section" tone="sun" className="flex flex-col gap-2 py-3.5">
      <h2 className="g-heading m-0">{t("title")}</h2>
      <p className="g-small m-0">
        {`${t("text")} ${t("minutes", { minutes: check.minutes })}`}
      </p>
      {/* side by side: neither is the larger one */}
      <div className="grid grid-cols-2 gap-2.5">
        <BigButton icon="play" href="/progress/check" className="px-3">
          {t("start")}
        </BigButton>
        <BigButton
          kind="quiet"
          className="px-3"
          onClick={() => skip.mutate()}
          disabled={skip.isPending}
        >
          {t("skip")}
        </BigButton>
      </div>
      {skip.isError && (
        <p role="alert" className="g-small m-0 font-bold">
          {errorMessage(skip.error)}
        </p>
      )}
    </Panel>
  );
}
