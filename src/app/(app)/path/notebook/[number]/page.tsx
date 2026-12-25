"use client";

/**
 * A notebook of the diary, open: on one page what it is about, on the other its twelve
 * pages. A page that has its colour opens, to be read again (`/path/page/[page]`).
 */
import { useTranslations } from "next-intl";
import { use } from "react";
import { WayBack } from "@/components/me/WayBack";
import { AppScreen } from "@/components/shell/GlassShell";
import { NotebookGrid } from "@/components/story/NotebookGrid";
import { OpenBook, PaperSheet, Written } from "@/components/story/Paper";
import { houseUrl } from "@/components/story/art";
import { useStoryPage } from "@/components/story/useStoryPage";
import { notebookPages } from "@/story";

export default function OpenNotebookPage({
  params,
}: {
  params: Promise<{ number: string }>;
}) {
  const number = Number(use(params).number);
  const t = useTranslations("story.notebooks");
  const view = useStoryPage(Number.isInteger(number) && number > 0);
  const book = view?.story.notebooks.find((one) => one.number === number);
  const way = <WayBack href="/path/notebooks" />;
  if (!view || !book)
    return (
      <AppScreen ground="desk" inner>
        {way}
      </AppScreen>
    );
  const { story, progress } = view;
  const here = progress.here.notebook;
  // a link may name one that is still closed: nothing of it is told early
  if (book.number > here)
    return (
      <AppScreen ground="desk" inner>
        {way}
        <PaperSheet>
          <h1 className="g-title m-0">{book.title}</h1>
          <p className="g-body m-0">{t("laterText")}</p>
        </PaperSheet>
      </AppScreen>
    );
  const house = houseUrl(book.to);
  return (
    <AppScreen ground="desk" inner>
      {way}
      <OpenBook>
        <PaperSheet>
          <header>
            <p className="g-small m-0 font-bold">
              {t("number", { number: book.number })}
            </p>
            <h1 className="g-title m-0">{book.title}</h1>
            {book.years && <p className="g-small m-0">{book.years}</p>}
          </header>
          {house && (
            // where the notebook's trail leads: the friend's own house
            // eslint-disable-next-line @next/next/no-img-element -- a small SVG of our own
            <img src={house} alt="" className="mx-auto w-[180px]" />
          )}
          {book.outline.map((line) => (
            <Written key={line}>{line}</Written>
          ))}
        </PaperSheet>
        <PaperSheet>
          <h2 className="g-heading m-0">{t("pages")}</h2>
          <p className="g-small m-0">
            {t(book.number < here ? "allRead" : "openOne", {
              page: progress.today.position.pageInNotebook,
            })}
          </p>
          <NotebookGrid
            pages={notebookPages(
              story,
              book.number,
              progress.pagesTurned,
              progress.pace.turnsPage
            )}
          />
        </PaperSheet>
      </OpenBook>
      {progress.here.telling !== "told" && book.number === here && (
        <p className="g-small g-on-sky m-0 text-center">
          {story.words.continues}
        </p>
      )}
    </AppScreen>
  );
}
