"use client";

/**
 * Your backpack: what days of play have put in it and what days away took out, seen
 * properly. The pack the person has now, large on the land, with its name, the days,
 * what it is and what the next one brings; what is in it, each piece named in a few
 * words; and every pack there is, small, on one ground: those up to the one carried now
 * in colour, those above it in outline with the days at which they come.
 *
 * The page tells the truth kindly (`lib/streak.ts`). After days away one calm line names
 * what is no longer in the pack ("the lamp is waiting at home") and that a game today
 * starts putting things back; no word blames. The ladder follows the pack as it is now,
 * and marks the best one ever reached with a small quiet sign when that is above it. The
 * rule is said once, plainly, at the foot of the ladder.
 *
 * The ways here are the pack on Today and the line on "How it is going"; a backend that
 * sends no pack offers neither, and the page then has its title alone.
 */
import { useTranslations } from "next-intl";
import { Panel, SectionTitle } from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { ArtPicture, Pack } from "@/components/pack/Pack";
import { PackScene } from "@/components/pack/PackScene";
import {
  FAMILY_BOX,
  PACK_LEVELS,
  TENT_ART,
  gearArt,
} from "@/components/pack/shapes";
import { usePackWords } from "@/components/pack/words";
import { useProgress } from "@/lib/progress";
import { useTrainingScreens } from "@/lib/programs";
import {
  AWAY_EMPTY,
  AWAY_STEP,
  type BackpackPage as Shown,
  PACKS,
  type Pack as PackOf,
  type PackLevel,
  backpackPage,
} from "@/lib/streak";

export default function BackpackPage() {
  const t = useTranslations("backpack.pack");
  const progress = useProgress(useTrainingScreens() === true);
  const page = backpackPage(progress.data?.picture?.pack);
  return (
    <SubPage title={t("title")} back="/progress" returns>
      {page && (
        <div className="g-backpack">
          <div className="flex flex-col gap-3.5">
            {page.kind === "first" ? (
              <Panel tone="strong">
                <p className="g-body m-0">{t("first")}</p>
              </Panel>
            ) : (
              <Yours page={page} />
            )}
            {/* only what is carried now is "in it": the best so far is at home */}
            {page.kind === "now" && <Inside pack={page.shown.pack} />}
          </div>
          <Ladder page={page} />
        </div>
      )}
    </SubPage>
  );
}

/** The pack on the land, and what is said of it. */
function Yours({ page }: { page: Exclude<Shown, { kind: "first" }> }) {
  const t = useTranslations("backpack");
  const words = usePackWords();
  const now = page.kind === "now" ? page.shown : null;
  const pack = page.kind === "now" ? page.shown.pack : page.pack;
  const waiting = now && words.waiting(now);
  const next = now && words.next(pack);
  return (
    <Panel as="section" tone="strong" pad={false} className="overflow-hidden">
      <PackScene level={pack.level} />
      <div className="g-small flex flex-col gap-1 px-5 py-4">
        {!now && <b>{t("pack.best")}</b>}
        <h2 className="g-heading m-0">{words.name(pack)}</h2>
        {now ? (
          <p className="g-body m-0 font-bold">
            {/* whether today is in the days is said to who listens, as it is drawn */}
            <span aria-hidden>{words.days(now)}</span>
            <span className="sr-only">{words.heard(now)}</span>
          </p>
        ) : (
          <p className="m-0">{t("again")}</p>
        )}
        {waiting && <p className="m-0">{waiting}</p>}
        <p className="m-0">{words.about(pack)}</p>
        {next && <p className="m-0">{next}</p>}
      </div>
    </Panel>
  );
}

/** What is in the pack: each piece drawn alone, with its few words. */
function Inside({ pack }: { pack: PackOf }) {
  const t = useTranslations("backpack.pack");
  if (pack.gear.length === 0) return null;
  return (
    <Panel as="section" tone="strong" className="flex flex-col gap-2">
      <SectionTitle>{t("inside")}</SectionTitle>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {pack.gear.map((gear) => {
          const art = gearArt(gear);
          return (
            <li key={gear} className="flex items-center gap-3">
              <span className="flex h-10 w-11 flex-none items-center justify-center">
                <ArtPicture
                  art={art}
                  scale={Math.min(44 / art.box.w, 40 / art.box.h)}
                />
              </span>
              <span className="g-small">{t(`gear.${gear}`)}</span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** The tallest pack's height in the ladder; the others follow on the same ground. */
const LADDER_HEIGHT = 108;
const LAST = PACK_LEVELS[PACK_LEVELS.length - 1];

/** How a pack of the ladder stands to the one carried now. */
type StepHow = "reached" | "now" | "coming" | "best";

/** Every pack on one ground, three to a row; under them the rule, said once. */
function Ladder({ page }: { page: Shown }) {
  const t = useTranslations("backpack.pack");
  const now = page.kind === "now" ? page.shown.pack.level : 0;
  const best =
    page.kind === "now"
      ? page.best
      : page.kind === "best"
        ? page.pack.level
        : null;
  const how = (level: PackLevel): StepHow =>
    level === now
      ? "now"
      : level < now
        ? "reached"
        : level === best
          ? "best"
          : "coming";
  return (
    <Panel as="section" tone="strong" className="flex flex-col gap-2.5">
      <SectionTitle>{t("ladder")}</SectionTitle>
      <ul className="g-packs m-0 list-none p-0">
        {PACK_LEVELS.map((level) => (
          <Step key={level} level={level} how={how(level)} />
        ))}
      </ul>
      <p className="g-small m-0">
        {t("rule", { step: AWAY_STEP, limit: AWAY_EMPTY })}
      </p>
    </Panel>
  );
}

/**
 * One pack of the ladder: in colour up to the one carried now, in outline above it, with
 * the days it comes at. The one the person has now stands on the "yours" tone; the best
 * ever reached, when it is above, has its small sign.
 */
function Step({ level, how }: { level: PackLevel; how: StepHow }) {
  const t = useTranslations("backpack.pack");
  const words = usePackWords();
  const days = PACKS[level - 1].from;
  const carried = how === "now" || how === "reached";
  const state = carried ? "full" : "outline";
  return (
    <li className="g-pack-step" data-how={how}>
      <span className="sr-only">{words.said(level, how)}</span>
      {how === "best" && (
        <span aria-hidden className="g-small flex flex-col items-center">
          <BestSign />
          {t("bestSign")}
        </span>
      )}
      <span className="flex items-end gap-0.5">
        {/* the last pack has two places: its tent stands beside it */}
        {level === LAST && (
          <ArtPicture
            art={TENT_ART}
            state={state}
            scale={(LADDER_HEIGHT * 0.9) / FAMILY_BOX.h}
          />
        )}
        <Pack level={level} state={state} height={LADDER_HEIGHT} family />
      </span>
      <span aria-hidden className={carried ? "g-small font-bold" : "g-small"}>
        {how === "now" ? t("now") : t(carried ? "from" : "at", { days })}
      </span>
    </li>
  );
}

/** A pennant on its stick: it marks a pack that is in outline now, and never says why. */
function BestSign() {
  return (
    <svg width={16} height={16} viewBox="0 0 16 16">
      <path
        d="M5 15 V2"
        stroke="var(--g-ink)"
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      <path
        d="M5 2.5 L13 5.2 L5 8 Z"
        fill="var(--p-orange)"
        stroke="var(--g-ink)"
        strokeWidth={1.25}
        strokeLinejoin="round"
      />
    </svg>
  );
}
