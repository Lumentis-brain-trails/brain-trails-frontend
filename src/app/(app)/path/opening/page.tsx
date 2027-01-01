"use client";

/**
 * The story's opening: the first time somebody with a program opens the app, one calm
 * screen. The companion's house in the mountains at first light, three sentences of
 * theirs on why they set out, and one thing to press.
 *
 * Somebody already in the middle of a program is told kindly that the story starts from
 * where they are: their pages are in the notebook, in colour. Read once on a browser,
 * like the welcome.
 */
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Character } from "@/components/cast/Character";
import { BigButton, Foot, HomePill, Panel, Screen } from "@/components/glass";
import { homeUrl } from "@/components/story/art";
import { useStoryPage } from "@/components/story/useStoryPage";
import { setStoryOpened } from "@/lib/story";
import { openingLines } from "@/story/walk";

export default function OpeningPage() {
  const t = useTranslations("story.opening");
  const router = useRouter();
  const view = useStoryPage();
  if (!view)
    return (
      <Screen>
        <HomePill />
      </Screen>
    );
  const { story, progress, teller } = view;
  // the house on the terrace, whoever lives in it: where every story starts
  const home = homeUrl(story.home);
  const walked = progress.pagesTurned > 0;
  return (
    <Screen horizon={300} className="max-w-[560px]">
      {home && (
        // eslint-disable-next-line @next/next/no-img-element -- a small SVG of our own
        <img src={home} alt={t("picture")} className="w-full rounded-[22px]" />
      )}
      {/* who speaks, as themselves: in front of the house when it is drawn */}
      <div className={home ? "relative -mt-24" : "flex justify-center"}>
        <Character who={teller} pose="wave" size={home ? 150 : 210} />
      </div>
      <Panel tone="strong" className="flex flex-col gap-2">
        {openingLines(story.words.opening).map((line) => (
          <p key={line} className="g-body m-0">
            {line}
          </p>
        ))}
        {walked && <p className="g-small m-0 font-bold">{t("already")}</p>}
      </Panel>
      <Foot>
        <BigButton
          onClick={() => {
            setStoryOpened();
            router.replace("/today");
          }}
        >
          {t(walked ? "goOn" : "setOut")}
        </BigButton>
      </Foot>
    </Screen>
  );
}
