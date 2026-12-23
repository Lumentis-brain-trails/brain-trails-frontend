"use client";

/**
 * Sample screens for the gallery: the canvas's boards rebuilt from the pieces, with made
 * up words. They are here to be looked at; the real screens live under `(app)`.
 */
import { useTranslations } from "next-intl";
import { Character } from "@/components/cast/Character";
import { NAME, type Who } from "@/components/cast/shapes";
import { type Companion, lineOf, pick } from "@/components/cast/voice";
import { Coin, GameScene } from "@/components/coins/Coin";
import { CoinRow, Medal } from "@/components/coins/CoinRow";
import { GameTile } from "@/components/coins/GameTile";
import { GAMES, GAME_SLUGS, type GameSlug } from "@/components/coins/games";
import {
  BackPill,
  BigButton,
  BottomBar,
  type DayState,
  Foot,
  GoalDots,
  ListenPill,
  Panel,
  Pill,
  Screen,
  SectionTitle,
  type Sky,
  SkyHeader,
  Speech,
  Steps,
  TextLink,
  Voice,
  WeekDots,
} from "@/components/glass";

interface Sample {
  sky: Sky | "auto";
  date: Date;
  companion: Companion;
}

const nothing = () => {};
const WEEK: DayState[] = [
  "done",
  "rest",
  "done",
  "today",
  "todo",
  "rest",
  "todo",
];

export function useWeek() {
  const t = useTranslations("admin.gallery.sample");
  return t("days")
    .split("|")
    .map((label, i) => ({ label, state: WEEK[i] }));
}

export function SampleBar({ wide = false }: { wide?: boolean }) {
  const t = useTranslations("admin.gallery.sample");
  return (
    <BottomBar
      brand={wide && <b className="g-heading px-4">{t("brand")}</b>}
      person={wide && <span className="g-small px-4">{t("person")}</span>}
      places={[
        { href: "#today", label: t("today"), icon: "today", current: true },
        { href: "#path", label: t("path"), icon: "path" },
        { href: "#games", label: t("games"), icon: "games" },
        { href: "#progress", label: t("progress"), icon: "progress" },
        { href: "#me", label: t("me"), icon: "me", news: t("news") },
      ]}
    />
  );
}

/** Today, with one game to start from. */
export function TodayScreen({
  sky,
  date,
  companion,
  wide,
}: Sample & { wide?: boolean }) {
  const t = useTranslations("admin.gallery.sample");
  const tGame = useTranslations("admin.gallery.games");
  const tCast = useTranslations("cast");
  const line = pick("hello", date, companion);
  const week = useWeek();
  return (
    <Screen sky={sky} horizon={300} bar={<SampleBar wide={wide} />}>
      <SkyHeader
        above={t("date")}
        title={t("hello")}
        action={
          <Pill icon="bell" dot onClick={nothing}>
            {t("notices")}
          </Pill>
        }
        figure={<Character who={line.who} pose="wave" size={212} />}
        height={226}
      />
      <Speech who={line.who}>{tCast(line.key)}</Speech>
      <Panel className="flex flex-col gap-4">
        <SectionTitle note={t("minutes", { count: 3 })}>
          {t("start")}
        </SectionTitle>
        <div className="flex items-center gap-4">
          <Coin slug="attraversamento" state="next" size={96} live />
          <div className="min-w-0">
            <b className="g-heading block">{tGame("attraversamento")}</b>
            <span className="g-small">{t("along")}</span>
          </div>
        </div>
        <BigButton icon="play" onClick={nothing}>
          {t("play")}
        </BigButton>
      </Panel>
      <Panel>
        <SectionTitle className="mb-3">{t("week")}</SectionTitle>
        <WeekDots label={t("week")} days={week} />
      </Panel>
    </Screen>
  );
}

/** Today for a program: the session's coins, joined. */
export function SessionScreen({ sky, date, companion }: Sample) {
  const t = useTranslations("admin.gallery.sample");
  const tCast = useTranslations("cast");
  const line = pick("hello", date, companion);
  return (
    <Screen sky={sky} horizon={280} bar={<SampleBar />}>
      <SkyHeader
        above={t("stage")}
        title={t("city")}
        figure={<Character who={line.who} pose="explain" size={204} />}
        height={206}
      />
      <Speech who={line.who}>{tCast(line.key)}</Speech>
      <Panel className="flex flex-col gap-4">
        <SectionTitle note={t("minutes", { count: 10 })}>
          {t("session")}
        </SectionTitle>
        <CoinRow
          coins={[
            { slug: "attraversamento", state: "done" },
            { slug: "rotonda-amici", state: "next" },
            { slug: "pranzo" },
          ]}
          size={78}
        />
        <BigButton icon="play" onClick={nothing}>
          {t("startSession")}
        </BigButton>
      </Panel>
      <Panel>
        <GoalDots title={t("week")} done={1} total={3} />
      </Panel>
    </Screen>
  );
}

/** Between two games. */
export function MomentScreen({ sky, date, companion }: Sample) {
  const t = useTranslations("admin.gallery.sample");
  const tCast = useTranslations("cast");
  const line = pick("between", date, companion);
  return (
    <Screen sky={sky} horizon={470} sun={{ x: 0.78, y: 0.3, r: 60 }}>
      <CoinRow
        coins={[
          { slug: "attraversamento", state: "done" },
          { slug: "cucina", state: "next" },
          { slug: "pranzo" },
        ]}
        size={70}
      />
      <div className="flex justify-center">
        <Character who={line.who} pose="rest" size={300} />
      </div>
      <Voice
        who={line.who}
        title={t("moment")}
        action={<ListenPill onClick={nothing} />}
      >
        {tCast(line.key)}
      </Voice>
      <Foot>
        <BigButton icon="play" onClick={nothing}>
          {t("go")}
        </BigButton>
        <BigButton kind="quiet" onClick={nothing}>
          {t("enough")}
        </BigButton>
      </Foot>
    </Screen>
  );
}

/** The end of a day. */
export function DoneScreen({ sky, date, companion }: Sample) {
  const t = useTranslations("admin.gallery.sample");
  const tCast = useTranslations("cast");
  const line = pick("done", date, companion);
  return (
    <Screen sky={sky} horizon={420}>
      <div className="flex items-end justify-center">
        <Character who={line.who} pose="celebrate" size={300} />
      </div>
      <Panel className="flex items-center gap-4">
        <Medal size={96} />
        <div>
          <b className="g-heading block">{t("stamp")}</b>
          <span className="g-small">{t("stampText")}</span>
        </div>
      </Panel>
      <Speech who={line.who} mood="happy">
        {tCast(line.key)}
      </Speech>
      <Foot>
        <BigButton onClick={nothing}>{t("today")}</BigButton>
      </Foot>
    </Screen>
  );
}

/** A game's page: its world, how it is played, the person who comes along. */
export function GameScreen({ slug, date }: { slug: GameSlug; date: Date }) {
  const t = useTranslations("admin.gallery.sample");
  const tGame = useTranslations("admin.gallery.games");
  const tArea = useTranslations("glass.area");
  const tCast = useTranslations("cast");
  const { hue, host } = GAMES[slug];
  const line = lineOf("before", host, date);
  return (
    <Screen sky="water" horizon={200} trail={false}>
      <div className="relative -mx-4 -mt-5 h-[340px] overflow-hidden px-4 pt-5">
        <GameScene slug={slug} />
        <div className="relative">
          <BackPill onClick={nothing} />
        </div>
      </div>
      <Panel tone="strong" className="-mt-12">
        <h1 className="g-title m-0">{tGame(slug)}</h1>
        <p className="g-small mt-1 mb-4">
          {tArea(slug)} · {NAME[host]}
        </p>
        <Steps hue={hue} items={t("steps").split("|")} />
      </Panel>
      <Speech who={host}>{tCast(line.key)}</Speech>
      <Foot>
        <BigButton icon="play" onClick={nothing}>
          {t("play")}
        </BigButton>
      </Foot>
    </Screen>
  );
}

/** The six games. */
export function GamesScreen({ sky }: { sky: Sky | "auto" }) {
  const t = useTranslations("admin.gallery.sample");
  const tGame = useTranslations("admin.gallery.games");
  const tArea = useTranslations("glass.area");
  return (
    <Screen sky={sky} horizon={190} bar={<SampleBar />}>
      <SkyHeader title={t("games")} height={92} />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        {GAME_SLUGS.map((slug, i) => (
          <GameTile
            key={slug}
            slug={slug}
            href={`#${slug}`}
            title={tGame(slug)}
            note={tArea(slug)}
            state={i === 0 ? "done" : "ready"}
          />
        ))}
      </div>
      <Panel className="flex justify-center">
        <TextLink href="#path">{t("path")}</TextLink>
      </Panel>
    </Screen>
  );
}

/** Everybody on one line of ground, to compare heights and styles. */
export function GroupPicture({ people }: { people: readonly Who[] }) {
  return (
    <div className="flex items-end justify-center" style={{ height: 300 }}>
      {people.map((who) => (
        <Character
          key={who}
          who={who}
          pose="intro"
          size={300}
          style={{ marginInline: -34 }}
        />
      ))}
    </div>
  );
}
