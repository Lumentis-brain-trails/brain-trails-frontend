"use client";

/**
 * The person's landscape (backend plan V6, guide 05 §3): their island, its places in
 * words, and what is new since last time.
 *
 * The island is the picture of its 3D model where the backend rendered this drawing of
 * the map (`IslandModel`, as in the phone app), and the island this browser draws by
 * itself otherwise, or when the picture does not come (`Island3D`).
 *
 * It stands in the shell's glass, with the person's places (`AppScreen`).
 * The words say where the person has been and what was not there before. They never say
 * that a place is good, or what it means; the mist is ground still to be seen, and never
 * something missing (`src/i18n/landscapeWords.test.ts`).
 */
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { Character } from "@/components/cast/Character";
import {
  BigButton,
  Foot,
  Notice,
  SectionTitle,
  SkyHeader,
  Speech,
  Voice,
} from "@/components/glass";
import {
  type Biome,
  type Island,
  type IslandNews,
  newsOf,
  placesByKind,
  readSeen,
  seenOf,
  writeSeen,
} from "@/lib/island";
import { pictureOf } from "@/lib/islandPicture";
import { BackButton, WayBack } from "@/components/me/WayBack";
import { AppScreen } from "@/components/shell/GlassShell";
import { Island3D } from "./Island3D";
import { IslandModel } from "./IslandModel";
import { PlaceIcon } from "./PlaceIcon";
import styles from "./island.module.css";
import { type IslandProblem, islandProblem, useIsland } from "./useIsland";

/** Under this much mist left there is nothing to say about it. */
const SOME_MIST = 0.12;

export interface IslandScreenProps {
  /** Whose device memory of "last time" this is: the account's id. */
  person: string;
  /** Where back goes, also from a page with nothing to show. */
  back: string;
  /** The last session's path on the map, when the API has one to give. */
  trail?: { x: readonly number[]; y: readonly number[] } | null;
}

/** The island's screen, asking for the island itself. */
export function IslandScreen(props: IslandScreenProps) {
  return <IslandView island={useIsland()} {...props} />;
}

/**
 * The island's screen for whoever has already asked (`IslandPage`). The island is asked
 * for once on a page and nowhere below it: a refusal is an answer, and a question that
 * ended in one is asked again by every new asker. The page waits on that question
 * before it draws this screen, so a second asker here would take the screen away, bring
 * it back and ask again, for ever, for somebody with no map yet.
 */
export function IslandView({
  island,
  person,
  back,
  trail,
}: IslandScreenProps & { island: ReturnType<typeof useIsland> }) {
  const t = useTranslations("island");
  if (island.data)
    return (
      <Shown
        // another drawing is another visit: the news are read again
        key={`${island.data.epoch}-${island.data.version}`}
        island={island.data}
        {...{ person, back, trail }}
      />
    );
  if (island.isError)
    return (
      <NoIsland
        problem={islandProblem(island.error)}
        retry={() => void island.refetch()}
        back={back}
      />
    );
  return (
    <AppScreen horizon={420} inner>
      <WayBack href={back} />
      <SkyHeader title={t("title")} below={t("loading")} height={380} />
    </AppScreen>
  );
}

function deviceStore(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function Shown({
  island,
  person,
  back,
  trail,
}: { island: Island } & IslandScreenProps) {
  const t = useTranslations("island");
  // what was there last time, read once: the page then remembers this visit
  const [news] = useState<IslandNews>(() =>
    newsOf(island, readSeen(person, deviceStore()))
  );
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => {
    writeSeen(person, deviceStore(), seenOf(island));
  }, [island, person]);

  // the island's model as a picture; one that does not come leaves the drawn island
  const model = useMemo(() => pictureOf(island), [island]);
  const [lost, setLost] = useState(false);

  const kinds = placesByKind(island);
  const label =
    kinds.length > 0
      ? t("picture", {
          places: kinds.map(({ biome }) => t(`place.${biome}`)).join(", "),
        })
      : t("pictureMist");
  return (
    <AppScreen
      horizon={420}
      inner
      sun={{ x: 0.84, y: 0.2, r: 34 }}
      className={styles.main}
    >
      <WayBack href={back} />
      <SkyHeader
        title={t("title")}
        below={t("sessions", { count: island.sessions })}
      />
      <div className={styles.layout}>
        {model && !lost ? (
          <IslandModel
            island={island}
            picture={model}
            selected={chosen}
            label={label}
            onLost={() => setLost(true)}
          />
        ) : (
          <Island3D
            island={island}
            trail={trail}
            selected={chosen}
            label={label}
          />
        )}
        <div className="flex min-w-0 flex-col gap-(--g-gap)">
          <Speech who="rosa" mood="happy">
            <News news={news} />
          </Speech>
          {(island.pending || island.stale) && <Notice>{t("pending")}</Notice>}
          {kinds.length > 0 && (
            <div
              className="g-panel g-rows overflow-hidden pb-2"
              data-tone="strong"
            >
              <SectionTitle className="px-[18px] pt-4 pb-2">
                {t("places")}
              </SectionTitle>
              {kinds.flatMap(({ biome, places }) =>
                places.map((place, k) => (
                  <button
                    key={place.id}
                    type="button"
                    aria-pressed={chosen === place.id}
                    className={`g-row pressable ${styles.place}`}
                    onClick={() =>
                      setChosen((now) => (now === place.id ? null : place.id))
                    }
                  >
                    <PlaceIcon biome={biome} />
                    <span className="g-row-words">
                      {isNew(news, biome, k) && (
                        <span className={`g-small ${styles.new}`}>
                          {t("new")}
                        </span>
                      )}
                      <b className="g-heading">
                        {k === 0 ? t(`name.${biome}`) : t(`another.${biome}`)}
                      </b>
                      <span>{t(`about.${biome}`)}</span>
                      {chosen === place.id && <b>{t("flag")}</b>}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
          <div className="g-panel g-pad" data-tone="strong">
            {island.mist > SOME_MIST && (
              <p className="g-small mt-0 mb-2.5">{t("mist")}</p>
            )}
            <p className="g-small m-0">{t("what")}</p>
          </div>
        </div>
      </div>
    </AppScreen>
  );
}

/** The tag goes on a kind seen for the first time: one of two woods has no name to tell. */
const isNew = (news: IslandNews, biome: Biome, k: number) =>
  news.kind === "place" && news.biome === biome && k === 0;

function News({ news }: { news: IslandNews }) {
  const t = useTranslations("island.news");
  switch (news.kind) {
    case "place":
      return t(`place.${news.biome}`);
    case "another":
      return t(`another.${news.biome}`);
    case "sessions":
      return t("sessions", { count: news.count });
    default:
      return t(news.kind);
  }
}

/** No island to show: why, in a sentence, and one way on. */
function NoIsland({
  problem,
  retry,
  back,
}: {
  problem: IslandProblem;
  retry: () => void;
  back: string;
}) {
  const t = useTranslations("island");
  return (
    <AppScreen horizon={360} inner>
      <WayBack href={back} />
      <SkyHeader
        title={t("title")}
        height={320}
        figure={<Character who="rosa" pose="explain" size={240} />}
      />
      <Voice who="rosa">{t(`none.${problem}`)}</Voice>
      <Foot>
        {problem === "failed" ? (
          <BigButton kind="quiet" onClick={retry}>
            {t("retry")}
          </BigButton>
        ) : (
          <BackButton kind="quiet" href={back}>
            {t("home")}
          </BackButton>
        )}
      </Foot>
    </AppScreen>
  );
}
