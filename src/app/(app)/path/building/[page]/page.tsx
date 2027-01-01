"use client";

/** A game of the story still being built, by the page it belongs to; see `Building`. */
import { use, useState } from "react";
import { Screen } from "@/components/glass";
import { WayBack } from "@/components/me/WayBack";
import { BuildingMoment, PrototypeStage } from "@/components/story/Building";
import { useStoryPage } from "@/components/story/useStoryPage";
import { isPrototype } from "@/prototypes";
import { futureGameAt, positionAt } from "@/story";

export default function BuildingPage({
  params,
}: {
  params: Promise<{ page: string }>;
}) {
  const page = Number(use(params).page);
  const game = futureGameAt(page);
  const view = useStoryPage(game !== null);
  const [playing, setPlaying] = useState(false);
  if (!view || !game)
    return (
      <Screen>
        <WayBack href="/exercises" />
      </Screen>
    );
  if (playing)
    return <PrototypeStage slug={game.slug} onEnd={() => setPlaying(false)} />;
  const content = positionAt(view.story, page).content;
  return (
    <BuildingMoment
      game={game}
      teller={view.teller}
      place={content && { page, place: content.place, year: content.year }}
      above={<WayBack href="/exercises" />}
      onPlay={isPrototype(game.slug) ? () => setPlaying(true) : undefined}
    />
  );
}
