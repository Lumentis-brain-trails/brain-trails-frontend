"use client";

/**
 * A page of the notebook, opened to be read again: its drawing in colour, the memory the
 * companion told when it was coloured, and the question they asked. Nothing is asked for
 * and nothing is kept: the question is a thought. The page is counted from the story's
 * first.
 *
 * Only a page that has its colour is told. One still in pencil shows its drawing and
 * says that its colour comes with its walk.
 */
import { useTranslations } from "next-intl";
import { use } from "react";
import { Panel } from "@/components/glass";
import { WayBack } from "@/components/me/WayBack";
import { AppScreen } from "@/components/shell/GlassShell";
import { PageDrawing } from "@/components/story/PageDrawing";
import { Teller } from "@/components/story/Teller";
import { useStoryPage } from "@/components/story/useStoryPage";
import { positionAt } from "@/story";

export default function NotebookPage({
  params,
}: {
  params: Promise<{ page: string }>;
}) {
  const page = Number(use(params).page);
  const t = useTranslations("story.page");
  const view = useStoryPage(Number.isInteger(page) && page > 0);
  const position = view && positionAt(view.story, page);
  if (!view || !position?.content)
    return (
      <AppScreen horizon={200} inner>
        <WayBack href="/path" />
      </AppScreen>
    );
  const { content } = position;
  const coloured = position.page <= view.progress.pagesTurned;
  return (
    <AppScreen horizon={210} inner>
      <WayBack href="/path" />
      <div className="g-open-page">
        <PageDrawing
          drawing={content.drawing}
          parts={coloured ? 3 : 0}
          label={t(coloured ? "drawnColour" : "drawnPencil", {
            place: content.place,
          })}
          className="mx-auto w-full max-w-[460px]"
        />
        <div className="flex flex-col gap-3.5">
          <Teller
            who={view.teller}
            above={t("where", {
              notebook: position.notebook,
              page: position.pageInNotebook,
            })}
            title={t("title", { place: content.place, year: content.year })}
          />
          {coloured ? (
            <>
              <Panel tone="strong">
                <p className="g-body m-0">{content.memory}</p>
              </Panel>
              <Panel tone="cream" className="flex flex-col gap-1">
                <h2 className="g-heading m-0">{t("question")}</h2>
                <p className="g-body m-0">{content.question}</p>
              </Panel>
            </>
          ) : (
            <Panel tone="strong">
              <p className="g-body m-0">{t("stillPencil")}</p>
            </Panel>
          )}
        </div>
      </div>
    </AppScreen>
  );
}
