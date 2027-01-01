"use client";

/**
 * The glass look, all of it on one page (docs/DESIGN.md, "The glass look").
 *
 * The switches at the top are the ones a person has - text size, the moment of the day,
 * solid panels, no motion - plus the day, so every piece can be looked at in every
 * state before a screen is built from it; the three moments also stand side by side.
 * Nothing here is real data and nothing is saved.
 */
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Character, Portrait } from "@/components/cast/Character";
import { MOODS, POSES } from "@/components/cast/figure";
import { Group } from "@/components/cast/Group";
import { NAME, WHO } from "@/components/cast/shapes";
import {
  type Companion,
  MOMENTS,
  VARIANTS,
  pick,
} from "@/components/cast/voice";
import { Coin, type CoinState, GameScene } from "@/components/coins/Coin";
import { Medal } from "@/components/coins/CoinRow";
import { GAMES, GAME_SLUGS, TRIAL_SLUGS } from "@/components/coins/games";
import {
  Backdrop,
  BackPill,
  Bell,
  BigButton,
  Card,
  GlassIcon,
  GlassRoot,
  GoalDots,
  IconDisc,
  Initials,
  ListRow,
  ListenPill,
  Message,
  Notice,
  Panel,
  Pill,
  RadioRows,
  Rows,
  SCENES_ORDER,
  Saying,
  type Scene,
  SectionTitle,
  Segments,
  Sheet,
  Speech,
  SwitchRow,
  TEXT_SIZES,
  TextField,
  type TextSize,
  Ticks,
  Title,
  WeekDots,
} from "@/components/glass";
import { SessionCard } from "@/components/today/SessionCard";
import { TrailArt } from "@/components/trails/TrailArt";
import { TrailNote } from "@/components/trails/TrailNote";
import { TRAIL_CARDS } from "@/components/trails/art";
import { MomentDemo } from "./MomentDemo";
import {
  DoneScreen,
  GameScreen,
  GamesScreen,
  MomentScreen,
  SessionScreen,
  TodayScreen,
  useWeek,
} from "./samples";

const COIN_STATES: CoinState[] = ["ready", "next", "done", "locked"];
/** A Thursday, so the sample's words and its line go together. */
const FIRST_DAY = "2026-12-10";
const nothing = () => {};

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-5">
      <h2 className="g-title m-0">{title}</h2>
      {children}
    </section>
  );
}

/** A phone's worth of screen. */
function Phone({
  text,
  children,
}: {
  text?: TextSize;
  children: React.ReactNode;
}) {
  return (
    <div
      data-text={text}
      className="w-[390px] flex-none overflow-hidden rounded-[36px] [&_.g-screen]:min-h-[844px]"
    >
      {children}
    </div>
  );
}

const Strip = ({ children }: { children: React.ReactNode }) => (
  <div className="flex items-start gap-6 overflow-x-auto pb-3">{children}</div>
);

/** Pieces as they are met: over the landscape. */
function Pieces() {
  const tGallery = useTranslations("admin.gallery");
  const t = useTranslations("admin.gallery.sample");
  const tGame = useTranslations("admin.gallery.games");
  const tCast = useTranslations("cast");
  const tAbout = useTranslations("app.about");
  const [company, setCompany] = useState<Companion>("everyone");
  const [voices, setVoices] = useState(true);
  const [open, setOpen] = useState(false);
  const week = useWeek();
  return (
    <div className="relative isolate overflow-hidden rounded-[36px] p-5">
      <Backdrop horizon={260} />
      <div className="grid items-start gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr))]">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-3">
            <BackPill onClick={nothing} />
            <ListenPill onClick={nothing} />
            <Bell href="#notices" label={t("bell")} />
            <Bell href="#notices" label={t("bell")} news={t("bellNews")} />
          </div>
          {/* what somebody says: a short line of their own, and a long one about the
              app, which is said a size smaller */}
          <Saying who="maria">{tCast("lines.hello.maria.a")}</Saying>
          <Saying who="paolo" pose="explain" side="left" small>
            {tAbout("bandWhat")}
          </Saying>
          <SessionCard
            title={t("session")}
            note={t("minutes", { count: 10 })}
            label={t("startSession")}
            href="#session"
            games={[
              {
                slug: "attraversamento",
                title: tGame("attraversamento"),
                state: "done",
              },
              {
                slug: "rotonda-amici",
                title: tGame("rotonda-amici"),
                state: "next",
              },
              { slug: "pranzo", title: tGame("pranzo"), state: "ready" },
            ]}
          />
          <BigButton icon="play" onClick={nothing}>
            {t("play")}
          </BigButton>
          <BigButton kind="sun" onClick={nothing}>
            {t("go")}
          </BigButton>
          <BigButton kind="quiet" onClick={() => setOpen(true)}>
            {t("open")}
          </BigButton>
          <BigButton disabled>{t("disabled")}</BigButton>
          <Panel>
            <SectionTitle className="mb-3">{t("week")}</SectionTitle>
            <WeekDots label={t("week")} days={week} />
          </Panel>
          <Panel>
            <GoalDots title={t("week")} done={1} total={3} />
          </Panel>
          <Panel tone="strong">
            <TextField
              label={t("field")}
              hint={t("fieldHint")}
              name="sample-name"
            />
          </Panel>
          <Panel tone="strong">
            <TextField
              label={t("field")}
              error={t("fieldError")}
              name="sample-name-wrong"
            />
          </Panel>
        </div>
        <div className="flex flex-col gap-4">
          <Notice
            kind="problem"
            title={t("noticeProblem")}
            action={
              <Pill icon="next" onClick={nothing}>
                {t("retry")}
              </Pill>
            }
          >
            {t("noticeProblemText")}
          </Notice>
          <Notice kind="done" title={t("noticeDone")}>
            {t("noticeDoneText")}
          </Notice>
          <Notice title={t("noticeInfo")} />
          <Rows label={t("me")}>
            <ListRow
              title={t("companion")}
              value={company === "everyone" ? undefined : NAME[company]}
              onClick={nothing}
            />
            <SwitchRow
              title={t("voices")}
              hint={t("voicesHint")}
              checked={voices}
              onChange={setVoices}
            />
            <ListRow title={t("reminder")} value={t("at")} onClick={nothing} />
            <ListRow title={t("plan")} value={t("plusTitle")} href="#plan" />
          </Rows>
          <Card
            art={<Coin slug="cucina" size={64} />}
            title={t("session")}
            sub={t("weekText")}
            href="#session"
            arrow
          />
          <Card
            tone="leaf"
            art={
              <IconDisc>
                <GlassIcon name="landscape" size={30} />
              </IconDisc>
            }
            title={t("city")}
            sub={t("stage")}
          />
          <Panel tone="sun">
            <Title as="h2">{t("plusTitle")}</Title>
            <p className="g-small mt-0 mb-3 font-bold">{t("plusNote")}</p>
            <Ticks items={t("plus").split("|")} />
          </Panel>
        </div>
        <div className="flex flex-col gap-4">
          <RadioRows
            legend={t("companion")}
            value={company}
            onChange={setCompany}
            options={[
              {
                value: "everyone" as Companion,
                title: tGallery("companion.everyone"),
                text: t("everyoneText"),
                art: (
                  <IconDisc>
                    <GlassIcon name="people" size={30} />
                  </IconDisc>
                ),
              },
              ...WHO.map((who) => ({
                value: who as Companion,
                title: NAME[who],
                text: tCast(`who.${who}.style`),
                art: <Portrait who={who} size={60} />,
              })),
            ]}
          />
          <div className="flex items-center gap-3">
            <Panel className="flex w-full items-center gap-3">
              <Initials name={t("person")} />
              <b className="g-body">{t("person")}</b>
            </Panel>
          </div>
          <div className="flex flex-col gap-3">
            <Message by={t("carer")}>{t("carerText")}</Message>
            <Message mine by={t("mine")}>
              {t("mineText")}
            </Message>
          </div>
          <Panel className="flex items-center gap-4">
            <Medal size={90} />
            <b className="g-heading">{t("stamp")}</b>
          </Panel>
        </div>
      </div>
      {open && (
        <Sheet title={t("sheet")} onClose={() => setOpen(false)}>
          <p className="g-body mt-0 mb-5">{t("sheetText")}</p>
          <div className="flex flex-col gap-3">
            <BigButton onClick={() => setOpen(false)}>{t("keep")}</BigButton>
            <BigButton kind="quiet" onClick={() => setOpen(false)}>
              {t("enough")}
            </BigButton>
          </div>
        </Sheet>
      )}
    </div>
  );
}

export function Gallery() {
  const t = useTranslations("admin.gallery");
  const tGlass = useTranslations("glass");
  const tCast = useTranslations("cast");
  const tTrails = useTranslations("app.trails");
  const [text, setText] = useState<TextSize>("normal");
  const [scene, setScene] = useState<Scene>("morning");
  const [solid, setSolid] = useState(false);
  const [still, setStill] = useState(false);
  const [companion, setCompanion] = useState<Companion>("everyone");
  const [day, setDay] = useState(FIRST_DAY);
  // noon, so no time zone moves it to another day
  const date = new Date(`${day || FIRST_DAY}T12:00:00`);
  const sample = { date, companion };

  return (
    <GlassRoot
      text={text}
      scene={scene}
      transparency={solid ? "off" : undefined}
      motion={still ? "off" : undefined}
      className="min-h-full bg-canvas"
    >
      <div className="mx-auto flex max-w-[1400px] flex-col gap-14 px-6 py-10">
        <header className="flex flex-col gap-5">
          <div>
            <h1 className="g-title m-0">{t("title")}</h1>
            <p className="g-body mt-1 mb-0">{t("intro")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Segments
              legend={tGlass("text.legend")}
              value={text}
              onChange={setText}
              options={TEXT_SIZES.map((value) => ({
                value,
                label: tGlass(`text.${value}`),
              }))}
            />
            <Segments
              legend={t("controls.light")}
              value={scene}
              onChange={setScene}
              options={SCENES_ORDER.map((value) => ({
                value,
                label: t(`controls.${value}`),
              }))}
            />
            <Segments
              legend={t("controls.glass")}
              value={solid ? "solid" : "transparent"}
              onChange={(v) => setSolid(v === "solid")}
              options={(["transparent", "solid"] as const).map((value) => ({
                value,
                label: t(`controls.${value}`),
              }))}
            />
            <Segments
              legend={t("controls.motion")}
              value={still ? "still" : "moving"}
              onChange={(v) => setStill(v === "still")}
              options={(["moving", "still"] as const).map((value) => ({
                value,
                label: t(`controls.${value}`),
              }))}
            />
          </div>
        </header>

        {/* the same landscape and the same Today, three times a day */}
        <Section title={t("sections.moments")}>
          <Strip>
            {SCENES_ORDER.map((moment) => (
              <figure key={moment} className="m-0 flex flex-col gap-2">
                <GlassRoot scene={moment} text={text}>
                  <Phone>
                    <TodayScreen {...sample} />
                  </Phone>
                </GlassRoot>
                <figcaption className="g-small font-bold">
                  {t(`controls.${moment}`)}
                </figcaption>
              </figure>
            ))}
          </Strip>
        </Section>

        <Section title={t("sections.screens")}>
          <Strip>
            {TEXT_SIZES.map((size) => (
              <Phone key={size} text={size}>
                <TodayScreen {...sample} />
              </Phone>
            ))}
          </Strip>
          <Strip>
            <Phone>
              <SessionScreen {...sample} />
            </Phone>
            <Phone>
              <MomentScreen {...sample} />
            </Phone>
            <Phone>
              <DoneScreen {...sample} />
            </Phone>
            <Phone>
              <GamesScreen />
            </Phone>
            <Phone>
              <GameScreen slug="pranzo" date={date} />
            </Phone>
          </Strip>
        </Section>

        <Section title={t("sections.wide")}>
          <div className="overflow-x-auto">
            <div className="w-[1280px] overflow-hidden rounded-[36px] [&_.g-screen]:min-h-[840px] [&_.g-screen-bar]:h-[808px]!">
              <TodayScreen {...sample} wide />
            </div>
          </div>
        </Section>

        <Section title={t("moment.title")}>
          <MomentDemo />
        </Section>

        <Section title={t("sections.pieces")}>
          <Pieces />
        </Section>

        {/* the pictures of "Why trails" in the chosen moment, and the note of a pause */}
        <Section title={tTrails("title")}>
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))]">
            {TRAIL_CARDS.map((card) => (
              <Panel key={card} solid className="flex flex-col gap-2">
                <TrailArt card={card} className="g-trail-art" />
                <b className="g-heading">{tTrails(`cards.${card}.title`)}</b>
              </Panel>
            ))}
          </div>
          <div className="relative isolate grid gap-4 overflow-hidden rounded-[36px] p-5 [grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr))]">
            <Backdrop horizon={40} />
            <TrailNote position={1} date={date} />
            <TrailNote position="end" date={date} more />
          </div>
        </Section>

        <Section title={t("sections.cast")}>
          <div className="relative isolate overflow-hidden rounded-[36px] p-5">
            <Backdrop horizon={270} />
            <Group people={WHO} />
          </div>
          {WHO.map((who) => (
            <Panel key={who} solid>
              <SectionTitle note={tCast(`who.${who}.trait`)}>
                {NAME[who]}
              </SectionTitle>
              <div className="mt-3 flex flex-wrap rounded-[18px] bg-(--sky)">
                {POSES.map((pose) => (
                  <Character
                    key={pose}
                    who={who}
                    pose={pose}
                    size={200}
                    label={tCast(`alt.${pose}`, { name: NAME[who] })}
                  />
                ))}
              </div>
            </Panel>
          ))}
        </Section>

        <Section title={t("sections.moods")}>
          <Panel solid className="flex flex-col gap-4">
            {WHO.map((who) => (
              <div key={who} className="flex flex-wrap items-center gap-4">
                {MOODS.map((mood) => (
                  <Portrait key={mood} who={who} mood={mood} size={92} />
                ))}
                <Portrait who={who} mood="calm" headband size={92} />
                <Portrait who={who} size={48} />
              </div>
            ))}
          </Panel>
        </Section>

        <Section title={t("sections.voices")}>
          <div className="flex flex-wrap items-end gap-4">
            <Segments
              legend={t("companion.label")}
              value={companion}
              onChange={setCompanion}
              options={[
                {
                  value: "everyone" as Companion,
                  label: t("companion.everyone"),
                },
                ...WHO.map((who) => ({ value: who, label: NAME[who] })),
              ]}
            />
            <div className="w-64">
              <TextField
                label={t("companion.date")}
                type="date"
                value={day}
                onChange={(event) => setDay(event.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(380px,100%),1fr))]">
            {MOMENTS.map((moment) => {
              const { who, key } = pick(moment, date, companion);
              return (
                <div key={moment} className="flex flex-col gap-2">
                  <b className="g-small">{t(`moments.${moment}`)}</b>
                  <Speech who={who}>{tCast(key)}</Speech>
                </div>
              );
            })}
          </div>
          <details>
            <summary className="g-body cursor-pointer py-3 font-bold">
              {t("companion.everyone")}
            </summary>
            {MOMENTS.map((moment) => (
              <Panel key={moment} solid className="mb-4">
                <SectionTitle className="mb-2">
                  {t(`moments.${moment}`)}
                </SectionTitle>
                {WHO.flatMap((who) =>
                  VARIANTS[moment].map((variant) => (
                    <p key={who + variant} className="g-small my-1">
                      <b>{NAME[who]}</b>{" "}
                      {tCast(`lines.${moment}.${who}.${variant}` as never)}
                    </p>
                  ))
                )}
              </Panel>
            ))}
          </details>
        </Section>

        <Section title={t("sections.coins")}>
          <Panel solid className="flex flex-col gap-6">
            {COIN_STATES.map((state) => (
              <div key={state} className="flex flex-wrap items-center gap-6">
                {GAME_SLUGS.map((slug) => (
                  <Coin
                    key={slug}
                    slug={slug}
                    state={state}
                    size={120}
                    live={state === "next"}
                    label={tGlass(`coin.${state}`, {
                      title: t(`games.${slug}`),
                    })}
                  />
                ))}
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-6">
              {[...GAME_SLUGS, ...TRIAL_SLUGS].map((slug) => (
                <Coin key={slug} slug={slug} size={48} />
              ))}
              <span className="flex flex-wrap gap-6 grayscale">
                {[...GAME_SLUGS, ...TRIAL_SLUGS].map((slug) => (
                  <Coin key={slug} slug={slug} size={48} />
                ))}
              </span>
            </div>
          </Panel>
        </Section>

        <Section title={t("sections.world")}>
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
            {GAME_SLUGS.map((slug) => (
              <figure key={slug} className="m-0">
                <div className="relative h-[320px] overflow-hidden rounded-[26px]">
                  <GameScene slug={slug} />
                </div>
                <figcaption className="g-small mt-2">
                  {t(`games.${slug}`)}, {NAME[GAMES[slug].host]}
                </figcaption>
              </figure>
            ))}
          </div>
        </Section>
      </div>
    </GlassRoot>
  );
}
