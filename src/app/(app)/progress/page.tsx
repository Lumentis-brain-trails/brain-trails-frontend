"use client";

/**
 * How it is going (plan V6, sprint 3, gap L15; backend decision V6-0007): one sentence
 * per area, the monthly round when it is due, and a picture of the person's own
 * practice: the days played this month as stamps, each game's highest level as a small
 * ladder, and, where the backend says so, that they are stronger at a game than the
 * average of people of their age.
 *
 * Under the month, where the backend sends it, the backpack those days fill: its days
 * and what comes next, or what waits at home after days away (`components/pack`).
 *
 * What this page still never does: show the value of a game's measure, a level lower
 * than one already reached, a trend, or anything that is not good news. What is not
 * said has nothing in its place: no grey twin, no "not yet". `moving` says only that
 * something changed. A backend that sends no picture leaves the page its words alone.
 *
 * Compact, as the phone app's `ProgressScreen`: the month and the areas share one
 * sheet and the header has its title alone, so the page is still read whole on a phone
 * with the monthly round on it, whose two buttons stand side by side, as easy to leave
 * as to take.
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
  Pill,
  Rows,
  SkyHeader,
} from "@/components/glass";
import { useIslandDoor } from "@/components/island/useIslandDoor";
import {
  Ladder,
  MonthStamps,
  StrongerLine,
} from "@/components/progress/Picture";
import { PackLine } from "@/components/pack/PackLine";
import { AppScreen } from "@/components/shell/GlassShell";
import { ApiRequestError } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { localized, useExercises } from "@/lib/exercises/catalogue";
import {
  type Area,
  type GamePicture,
  type Progress,
  useProgress,
  useSkipCheck,
} from "@/lib/progress";
import { packLine } from "@/lib/streak";
import { useStatisticsDoor } from "@/lib/statistics";
import { ladderSteps, monthStamps } from "@/lib/progressShapes";
import { isNoProgram, useTrainingScreens } from "@/lib/programs";

export default function ProgressPage() {
  const t = useTranslations("app.progress");
  const errorMessage = useErrorMessage();
  const tIsland = useTranslations("island");
  const island = useIslandDoor();
  const tStatistics = useTranslations("statistics");
  const router = useRouter();
  const on = useTrainingScreens();
  const progress = useProgress(on === true);
  // the numbers, for who asks for them: a row only where the backend has them
  const statistics = useStatisticsDoor() === "open";
  const refused =
    progress.error instanceof ApiRequestError ? progress.error.status : null;
  // Free has no such page: an old link leads to Today
  const none = on === false || refused === 403;
  useEffect(() => {
    if (none) router.replace("/today");
  }, [none, router]);
  if (none) return null;
  // absent from an older backend: the page is then its words alone
  const picture = progress.data?.picture ?? undefined;
  const gameOf = (slug: string) =>
    picture?.games?.find((g) => g.exercise === slug);
  // a month that cannot be drawn (no day to stand on) is not on the sheet at all
  const month =
    picture?.month && monthStamps(picture.month).length > 0
      ? picture.month
      : undefined;
  const areas = progress.data?.areas ?? [];
  // the backpack those days fill: a line under them, when there is something to say
  const line = packLine(picture?.pack);
  return (
    <AppScreen horizon={170} className="g-fit">
      {/* the title alone: the room under it is the picture's */}
      <SkyHeader
        title={t("title")}
        action={
          island && (
            <Pill icon="landscape" href="/island">
              {tIsland("title")}
            </Pill>
          )
        }
      />
      {/* asking again for something already on the page and failing is no notice */}
      {progress.isError &&
        !progress.data &&
        (isNoProgram(progress.error) ? (
          <Notice>{t("waiting")}</Notice>
        ) : (
          <Notice kind="problem">{errorMessage(progress.error)}</Notice>
        ))}
      {progress.data?.check.due && <Check check={progress.data.check} />}
      {progress.data && areas.length === 0 && <Notice>{t("none")}</Notice>}
      {progress.data && (areas.length > 0 || month || line) && (
        // one sheet: this month, then a line per area, all of them in sight, with the
        // monthly round above them too. The panel's edge and the coin give each
        // sentence the width to stay on one line on a phone.
        <Panel tone="strong" pad={false} className="flex flex-col gap-2 p-3.5">
          {month && <MonthStamps month={month} />}
          {line && (
            <>
              {month && <hr className="g-rule" />}
              <PackLine line={line} />
            </>
          )}
          {(month || line) && areas.length > 0 && <hr className="g-rule" />}
          {areas.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {areas.map((area) => (
                <AreaRow
                  key={`${area.domain}-${area.exercise}`}
                  area={area}
                  game={gameOf(area.exercise)}
                />
              ))}
            </ul>
          )}
          {statistics && (
            // the sheet's last line: the row has its own margins
            <div className="-mx-3.5 -mb-3.5">
              <hr className="g-rule mx-3.5" />
              <ListRow title={tStatistics("row")} href="/account/statistics" />
            </div>
          )}
        </Panel>
      )}
      {statistics && !(areas.length > 0 || month || line) && progress.data && (
        // no sheet to end: the row stands on its own
        <Rows>
          <ListRow title={tStatistics("row")} href="/account/statistics" />
        </Rows>
      )}
    </AppScreen>
  );
}

function AreaRow({ area, game }: { area: Area; game?: GamePicture }) {
  const t = useTranslations("app.progress");
  const tArea = useTranslations("glass.area");
  const locale = useLocale();
  const cards = useExercises().data;
  const name =
    localized(cards?.find((c) => c.slug === area.exercise)?.title, locale) ||
    area.exercise;
  const steps = game ? ladderSteps(game.best_level, game.levels) : null;
  return (
    <li className="flex items-center gap-2.5">
      <GameCoin slug={area.exercise} size={40} />
      <div className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <b className="g-body min-w-0 flex-1">
            {isGameSlug(area.exercise) ? tArea(area.exercise) : name}
          </b>
          {steps && (
            <Ladder
              steps={steps}
              label={t("ladder", {
                best: steps.filter(Boolean).length,
                levels: steps.length,
              })}
            />
          )}
        </span>
        <span className="g-small block">{t(`state.${area.state}`)}</span>
        {/* only `true` is ever drawn: what is not said has nothing in its place */}
        {game?.stronger_for_age === true && <StrongerLine />}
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
