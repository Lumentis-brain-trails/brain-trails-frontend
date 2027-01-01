"use client";

/**
 * A page of the diary, opened to be read again, counted from the story's first.
 *
 * On one page the companion's: the drawing in colour, taped, and the memory they told
 * when it was coloured. Beside it (under it on a phone) the person's: the question the
 * companion asked, and whatever the person felt like writing. Where notes are not kept
 * (`story_notes` off) the question is a thought, as it was.
 *
 * Only a page that has its colour is told. One still in pencil shows its drawing and
 * says that its colour comes with its walk.
 */
import { useTranslations } from "next-intl";
import { use } from "react";
import { Pill } from "@/components/glass";
import { WayBack } from "@/components/me/WayBack";
import { AppScreen } from "@/components/shell/GlassShell";
import { NoteBox } from "@/components/story/NoteBox";
import { PageDrawing } from "@/components/story/PageDrawing";
import { OpenBook, PaperSheet, Taped, Written } from "@/components/story/Paper";
import { useStoryPage } from "@/components/story/useStoryPage";
import { useStoryNotes } from "@/lib/storyNotes";
import { positionAt } from "@/story";

export default function NotebookPage({
  params,
}: {
  params: Promise<{ page: string }>;
}) {
  const page = Number(use(params).page);
  const t = useTranslations("story.page");
  const view = useStoryPage(Number.isInteger(page) && page > 0);
  const notes = useStoryNotes();
  const position = view && positionAt(view.story, page);
  if (!view || !position?.content)
    return (
      <AppScreen ground="desk" inner>
        <WayBack href="/path" />
      </AppScreen>
    );
  const { content } = position;
  const { story, progress } = view;
  /** A page that has its colour, or null: only those are leafed through. */
  const told = (at: number) => {
    if (at < 1 || at > progress.pagesTurned) return null;
    const one = positionAt(story, at);
    return one.content ? one : null;
  };
  const coloured = told(position.page) !== null;
  const theirs = (
    <PaperSheet>
      <header>
        <p className="g-small m-0 font-bold">
          {t("where", {
            notebook: position.notebook,
            page: position.pageInNotebook,
          })}
        </p>
        <h1 className="g-title m-0">
          {t("title", { place: content.place, year: content.year })}
        </h1>
      </header>
      <Taped>
        <PageDrawing
          drawing={content.drawing}
          parts={coloured ? 3 : 0}
          label={t(coloured ? "drawnColour" : "drawnPencil", {
            place: content.place,
          })}
        />
      </Taped>
      {coloured ? (
        <Written>{content.memory}</Written>
      ) : (
        <p className="g-body m-0">{t("stillPencil")}</p>
      )}
    </PaperSheet>
  );
  return (
    <AppScreen ground="desk" inner>
      <WayBack href="/path" />
      {coloured ? (
        <OpenBook>
          {theirs}
          <PaperSheet tint="cream">
            <h2 className="g-title m-0">{t("question")}</h2>
            <p className="g-body m-0 font-bold">{content.question}</p>
            {notes.on && <NoteBox key={position.page} page={position.page} />}
          </PaperSheet>
        </OpenBook>
      ) : (
        theirs
      )}
      <nav className="g-ways">
        <Leaf to={told(position.page - 1)} icon="back" />
        <Leaf to={told(position.page + 1)} icon="next" />
      </nav>
    </AppScreen>
  );
}

/**
 * To the page before or after, where it has its colour. It takes this page's place, so
 * that Back leads out of the diary and not through every page that was read.
 */
function Leaf({
  to,
  icon,
}: {
  to: ReturnType<typeof positionAt> | null;
  icon: "back" | "next";
}) {
  const t = useTranslations("story.page");
  if (!to) return null;
  return (
    <Pill
      href={`/path/page/${to.page}`}
      replace
      icon={icon}
      label={t("leafSay", { page: to.pageInNotebook })}
      className={icon === "next" ? "ml-auto" : undefined}
    >
      {t("leaf", { page: to.pageInNotebook })}
    </Pill>
  );
}
