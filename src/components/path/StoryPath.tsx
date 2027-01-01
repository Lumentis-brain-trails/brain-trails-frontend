"use client";

/**
 * The path, for whoever has a program: it is the story (the phone app's `docs/STORY.md`).
 *
 * Two views of the same walk. The map: the valley with what was trodden, today's stretch
 * and where the companion stands. The notebook: the twelve pages of the notebook the
 * person is in, in colour once walked and in pencil until then, today's marked, and the
 * way to all the notebooks. On a phone there is a switch between them, as in the app; a
 * wide window has room for both, side by side, and shows no switch. The notebook is the
 * diary's own place: a page of paper, and on a phone the desk it lies on in place of the
 * landscape.
 *
 * Nothing here is closed and nothing is counted against the person: a page that does not
 * turn today says when the next one opens.
 */
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { NAME } from "@/components/cast/shapes";
import {
  ListRow,
  Notice,
  Panel,
  Rows,
  Segments,
  SkyHeader,
} from "@/components/glass";
import { AppScreen } from "@/components/shell/GlassShell";
import { MapHelp } from "@/components/story/MapHelp";
import { NotebookGrid } from "@/components/story/NotebookGrid";
import { PaperSheet } from "@/components/story/Paper";
import { ValleyMap } from "@/components/story/ValleyMap";
import { useFormatLocale } from "@/i18n/formatLocale";
import { formatDay } from "@/lib/format";
import type { MyProgram } from "@/lib/programs";
import type { StoryView } from "@/lib/story";
import { type Story, type StoryProgress, storyLocale, trailOf } from "@/story";

type Shown = "map" | "book";

/**
 * The view chosen last, for as long as the page is loaded: the way back from a page of
 * the notebook leads to the notebook, as in the phone app, whose places stay open.
 */
let lastShown: Shown = "map";

/** What the map's top says of today, in the story's own words where it has them. */
function useTodayLine(story: Story, progress: StoryProgress): string {
  const t = useTranslations("story.path");
  const locale = storyLocale(useLocale());
  if (progress.allWalked) return story.words.allWalked;
  if (progress.pace.waitsFor === "tomorrow") return t("waitTomorrow");
  if (progress.pace.waitsFor === "monday") return t("waitMonday");
  const page = progress.here.content;
  if (page)
    return t("todayStretch", { from: page.stretch.from, to: page.stretch.to });
  const trail = progress.here.book?.trail
    ? trailOf(progress.here.book.trail)
    : null;
  return trail
    ? t("todayOnTrail", { trail: trail.name[locale] })
    : story.words.continues;
}

export function StoryPath({
  view,
  program,
}: {
  view: Extract<StoryView, { kind: "story" }>;
  program: MyProgram;
}) {
  const t = useTranslations("story.path");
  const tPath = useTranslations("app.path");
  const tMap = useTranslations("story.map");
  const dates = useFormatLocale();
  const [shown, setShown] = useState<Shown>(lastShown);
  const show = (next: Shown) => {
    lastShown = next;
    setShown(next);
  };
  const { story, progress, teller } = view;
  const book = progress.here.book;
  const line = useTodayLine(story, progress);
  const asked = program.targets?.sessions_per_week ?? null;
  const note =
    program.stage === "upcoming"
      ? tPath("upcoming", { date: formatDay(program.starts_on, dates) })
      : program.organisation && asked !== null && asked > 0
        ? tPath("asked", { name: program.organisation, times: asked })
        : null;
  return (
    <AppScreen horizon={190} className="g-fit g-story-path">
      {/* on a phone the notebook's view is on the desk; side by side with the map the
          two share the landscape */}
      {shown === "book" && <div className="g-desk-under" aria-hidden />}
      <SkyHeader
        above={program.organisation ?? undefined}
        title={tPath("title")}
        below={
          book
            ? book.years
              ? t("notebookYears", {
                  number: book.number,
                  title: book.title,
                  years: book.years,
                })
              : t("notebook", { number: book.number, title: book.title })
            : undefined
        }
      />
      <div className="g-story-switch">
        <Segments
          legend={t("views")}
          options={[
            { value: "map", label: t("map") },
            { value: "book", label: t("book") },
          ]}
          value={shown}
          onChange={show}
        />
      </div>
      <div className="g-story-views" data-shown={shown}>
        <section className="g-story-map" aria-label={t("map")}>
          <ValleyMap
            progress={progress}
            teller={teller}
            caption={line}
            label={tMap("label", { caption: line })}
          />
          <MapHelp teller={teller} shown={shown === "map"} />
        </section>
        <section className="g-story-book" aria-label={t("book")}>
          {progress.here.telling !== "told" && (
            <Notice>{story.words.continues}</Notice>
          )}
          <PaperSheet>
            <p className="g-small m-0 font-bold">
              {`${t("pageOf", {
                page: progress.today.position.pageInNotebook,
                total: progress.pages.length,
              })} · ${line}`}
            </p>
            <NotebookGrid pages={progress.pages} />
          </PaperSheet>
          <Rows>
            <ListRow
              title={t("allNotebooks", { name: NAME[teller] })}
              href="/path/notebooks"
            />
          </Rows>
          {note && (
            <Panel className="py-3">
              <p className="g-small m-0 text-center">{note}</p>
            </Panel>
          )}
        </section>
      </div>
    </AppScreen>
  );
}
