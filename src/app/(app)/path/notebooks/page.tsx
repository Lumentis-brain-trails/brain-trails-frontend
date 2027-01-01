"use client";

/**
 * The diary of the companion's life: its notebooks on the desk, each with its years on
 * the cover. One the person has reached opens (`/path/notebook/[number]`). One still to
 * come is closed: its cover says its title and its years, and that it opens when the one
 * before it is finished. Nothing of it is told early.
 */
import { useTranslations } from "next-intl";
import Link from "next/link";
import { NAME } from "@/components/cast/shapes";
import { SkyHeader } from "@/components/glass";
import { WayBack } from "@/components/me/WayBack";
import { AppScreen } from "@/components/shell/GlassShell";
import { Cover } from "@/components/story/Paper";
import { useStoryPage } from "@/components/story/useStoryPage";

export default function NotebooksPage() {
  const t = useTranslations("story.notebooks");
  const view = useStoryPage();
  if (!view)
    return (
      <AppScreen ground="desk" inner>
        <WayBack href="/path" />
      </AppScreen>
    );
  const { story, progress, teller } = view;
  const here = progress.here.notebook;
  // the notebooks that walk a trail, and any other once the person is in it
  const books = story.notebooks.filter(
    (book) => book.trail !== null || book.number <= here
  );
  const name = NAME[teller];
  return (
    <AppScreen ground="desk" inner>
      <WayBack href="/path" />
      <SkyHeader title={t("title", { name })} below={t("about", { name })} />
      <div className="g-open-room">
        <ul className="g-shelf m-0 list-none p-0">
          {books.map((book) => {
            const state =
              book.number < here
                ? "done"
                : book.number === here
                  ? "here"
                  : "later";
            const cover = (
              <Cover
                number={book.number}
                title={book.title}
                years={book.years}
                state={t(state)}
                closed={state === "later"}
                here={state === "here"}
              />
            );
            const called = book.years
              ? t("name", { title: book.title, years: book.years })
              : book.title;
            return (
              <li key={book.id}>
                {state === "later" ? (
                  cover
                ) : (
                  <Link
                    href={`/path/notebook/${book.number}`}
                    aria-label={`${called}. ${t(state)}`}
                    className="pressable block h-full rounded-[10px]"
                  >
                    {cover}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <p className="g-small g-on-sky m-0 text-center">{t("laterText")}</p>
    </AppScreen>
  );
}
