"use client";

/**
 * Sample screens for the gallery: the canvas's boards rebuilt from the pieces, with made
 * up words. They are here to be looked at; the real screens live under `(app)`.
 */
import { useTranslations } from "next-intl";
import { Character } from "@/components/cast/Character";
import { NAME } from "@/components/cast/shapes";
import { type Companion, lineOf, pick } from "@/components/cast/voice";
import { GameScene } from "@/components/coins/Coin";
import { CoinRow, Medal } from "@/components/coins/CoinRow";
import { GameTile } from "@/components/coins/GameTile";
import { GAMES, GAME_SLUGS, type GameSlug } from "@/components/coins/games";
import {
  BackPill,
  Bell,
  BigButton,
  BottomBar,
  type DayState,
  Foot,
  GoalDots,
  ListenPill,
  Panel,
  Saying,
  Screen,
  SectionTitle,
  SkyHeader,
  Speech,
  Steps,
  TextLink,
  Voice,
  WeekDots,
} from "@/components/glass";
import { SessionCard } from "@/components/today/SessionCard";

interface Sample {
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

/**
 * Today: the date and the greeting with the bell, whoever comes along on the land
 * beside what they say, the day's session as one card, the week.
 */
export function TodayScreen({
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
    <Screen
      horizon={300}
      sun={{ x: 0.8, y: 0.55, r: 62 }}
      bar={<SampleBar wide={wide} />}
    >
      <header className="g-today-head g-on-sky">
        <div className="g-today-words">
          <p className="g-small m-0 font-bold">{t("date")}</p>
          <h1 className="g-title m-0">{t("hello")}</h1>
        </div>
        <Bell href="#notices" label={t("bell")} news={t("bellNews")} />
      </header>
      <Saying who={line.who}>{tCast(line.key)}</Saying>
      <SessionCard
        title={t("session")}
        note={t("minutes", { count: 10 })}
        label={t("startSession")}
        href="#session"
        games={[
          {
            slug: "attraversamento",
            title: tGame("attraversamento"),
            state: "next",
          },
          { slug: "cucina", title: tGame("cucina"), state: "ready" },
          { slug: "pranzo", title: tGame("pranzo"), state: "ready" },
        ]}
      />
      <Panel className="flex flex-col gap-2.5">
        <SectionTitle>{t("week")}</SectionTitle>
        <WeekDots label={t("week")} days={week} />
      </Panel>
    </Screen>
  );
}

/** Today for a program: the session's coins, joined. */
export function SessionScreen({ date, companion }: Sample) {
  const t = useTranslations("admin.gallery.sample");
  const tCast = useTranslations("cast");
  const line = pick("hello", date, companion);
  return (
    <Screen horizon={280} bar={<SampleBar />}>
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
export function MomentScreen({ date, companion }: Sample) {
  const t = useTranslations("admin.gallery.sample");
  const tCast = useTranslations("cast");
  const line = pick("between", date, companion);
  return (
    <Screen horizon={470} sun={{ x: 0.78, y: 0.3, r: 60 }}>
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
export function DoneScreen({ date, companion }: Sample) {
  const t = useTranslations("admin.gallery.sample");
  const tCast = useTranslations("cast");
  const line = pick("done", date, companion);
  return (
    <Screen horizon={420}>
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
    <Screen horizon={200}>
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
export function GamesScreen() {
  const t = useTranslations("admin.gallery.sample");
  const tGame = useTranslations("admin.gallery.games");
  const tArea = useTranslations("glass.area");
  return (
    <Screen horizon={190} bar={<SampleBar />}>
      <SkyHeader title={t("games")} />
      <div className="g-tiles">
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
