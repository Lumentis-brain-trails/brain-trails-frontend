"use client";

/**
 * All the notebooks: the companion's life in its parts, each with its years, one open at
 * a time. A notebook the person has reached opens onto what it is about and its twelve
 * pages. One still to come says its title and its years, and that it opens when the one
 * before it is finished: nothing of it is told early.
 */
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { GlassIcon, Panel } from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { NotebookGrid } from "@/components/story/NotebookGrid";
import { houseUrl } from "@/components/story/art";
import { useStoryPage } from "@/components/story/useStoryPage";
import { type Notebook, notebookPages } from "@/story";

/** The one opened last, for as long as the page is loaded: the way back finds it open. */
let lastOpen: number | null = null;
const rememberOpen = (number: number) => {
  lastOpen = number;
};

type Standing = "done" | "here" | "later";

export default function NotebooksPage() {
  const t = useTranslations("story.notebooks");
  const view = useStoryPage();
  const id = useId();
  // the one opened by hand; 0 when that one was closed, null before any was touched
  const [open, setOpen] = useState<number | null>(lastOpen);
  const show = (number: number) => {
    rememberOpen(number);
    setOpen(number);
  };
  if (!view)
    return (
      <SubPage title={t("title")} back="/path">
        {null}
      </SubPage>
    );
  const { story, progress } = view;
  const here = progress.here.notebook;
  const shown = open ?? here;
  // the notebooks that walk a trail, and any other once the person is in it
  const books = story.notebooks.filter(
    (book) => book.trail !== null || book.number <= here
  );
  const standing = (book: Notebook): Standing =>
    book.number < here ? "done" : book.number === here ? "here" : "later";
  return (
    <SubPage title={t("title")} back="/path">
      {books.map((book) => {
        const state = standing(book);
        const expanded = shown === book.number;
        const house = houseUrl(book.to);
        return (
          <Panel key={book.id} as="section" tone="strong" pad={false}>
            <h2 className="m-0">
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={`${id}-${book.number}`}
                onClick={() => show(expanded ? 0 : book.number)}
                className="g-row pressable rounded-[26px] py-3"
              >
                <span className="g-book-mark" data-state={state} aria-hidden>
                  {state === "done" ? (
                    <GlassIcon name="tick" size={22} stroke={3} />
                  ) : (
                    book.number
                  )}
                </span>
                <span className="g-row-words">
                  <b className="g-body">{book.title}</b>
                  <span>
                    {book.years ? `${book.years} · ${t(state)}` : t(state)}
                  </span>
                </span>
                <GlassIcon
                  name="next"
                  size={22}
                  className={expanded ? "rotate-90" : undefined}
                />
              </button>
            </h2>
            {expanded && (
              <div
                id={`${id}-${book.number}`}
                className="flex flex-col gap-3 px-4 pb-4"
              >
                {state === "later" ? (
                  <p className="g-body m-0">{t("laterText")}</p>
                ) : (
                  <>
                    {house && (
                      // where the notebook's trail leads: the friend's own house
                      // eslint-disable-next-line @next/next/no-img-element -- a small SVG of our own
                      <img src={house} alt="" className="mx-auto w-[180px]" />
                    )}
                    <div className="g-small flex flex-col gap-1.5">
                      {book.outline.map((line) => (
                        <p key={line} className="m-0">
                          {line}
                        </p>
                      ))}
                    </div>
                    <NotebookGrid
                      pages={notebookPages(
                        story,
                        book.number,
                        progress.pagesTurned,
                        progress.pace.turnsPage
                      )}
                    />
                  </>
                )}
              </div>
            )}
          </Panel>
        );
      })}
    </SubPage>
  );
}
