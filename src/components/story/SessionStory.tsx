"use client";

/**
 * What the story shows in a session.
 *
 * Between the games the page of the notebook takes its colour, a part for each game
 * (`WalkPicture`). When the last game is done the page is whole, and the companion tells
 * what the stretch brought back, then the memory, then asks "And you?": whoever feels
 * like it writes a note of their own, which stands beside the page in the diary
 * (`NoteBox`); nobody has to, and the way on is never held. On a notebook's last page
 * come the thanks, the letter that answers the notebook, and who joins and what opens.
 * Each is its own calm screen with one thing to press (`StoryEnd`). Twin of the phone
 * app's.
 */
import { useLocale, useTranslations } from "next-intl";
import { Character } from "@/components/cast/Character";
import { NAME, WHO, type Who } from "@/components/cast/shapes";
import {
  BackPill,
  BigButton,
  Foot,
  HomePill,
  Panel,
  Saying,
  Screen,
} from "@/components/glass";
import { FocusTitle } from "@/components/moments/Moment";
import { useStoryNotes } from "@/lib/storyNotes";
import { type Page, storyLocale, trailOf } from "@/story";
import { type EndStep, type PageWalk, thanksOf } from "@/story/walk";
import { NoteBox } from "./NoteBox";
import { PageDrawing } from "./PageDrawing";
import { Teller } from "./Teller";

const isWho = (who: string): who is Who =>
  (WHO as readonly string[]).includes(who);

/** The names of everybody in the story: the five, and Marta. */
const nameOf = (who: string): string =>
  isWho(who) ? NAME[who] : who.charAt(0).toUpperCase() + who.slice(1);

/** The page as it stands in a session: in pencil, with some of its colour, or whole. */
export function PagePicture({
  page,
  parts,
  className,
}: {
  page: Page;
  parts: number;
  className?: string;
}) {
  const t = useTranslations("story.page");
  const label =
    parts <= 0
      ? t("drawnPencil", { place: page.place })
      : parts >= 3
        ? t("drawnColour", { place: page.place })
        : t("drawnParts", { place: page.place, parts });
  return (
    <PageDrawing
      drawing={page.drawing}
      parts={parts}
      label={label}
      className={className}
    />
  );
}

/**
 * The walk as a session shows it before a game: whoever walks, as themselves, beside the
 * page as it stands (what the games so far have coloured).
 */
export function WalkPicture({
  who,
  page,
  parts,
}: {
  who: Who;
  page: Page;
  parts: number;
}) {
  return (
    <div className="g-moment-page flex items-end justify-center gap-2.5">
      <Character who={who} pose="explain" size={160} />
      <PagePicture page={page} parts={parts} className="mb-2 w-[190px]" />
    </div>
  );
}

export function StoryEnd({
  walk,
  step,
  onNext,
  onBack,
  onHome,
}: {
  walk: PageWalk;
  step: EndStep;
  onNext: () => void;
  /** The screen before this one; none on the first. */
  onBack?: () => void;
  /** Out of the session: it is over and kept already. */
  onHome: () => void;
}) {
  const t = useTranslations("story.session");
  const tPage = useTranslations("story.page");
  const locale = storyLocale(useLocale());
  const { page, teller, position } = walk;
  const book = position.book;
  const notes = useStoryNotes();
  const foot = (
    <Foot>
      <BigButton onClick={onNext}>{t("continue")}</BigButton>
    </Foot>
  );
  const ways = onBack ? (
    <BackPill onClick={onBack} home={onHome} />
  ) : (
    <div className="flex">
      <HomePill onClick={onHome} />
    </div>
  );
  if (!page)
    return (
      <Screen>
        {ways}
        {foot}
      </Screen>
    );
  const where = tPage("where", {
    notebook: position.notebook,
    page: position.pageInNotebook,
  });
  const title = tPage("title", { place: page.place, year: page.year });

  if (step === "page")
    return (
      <Screen horizon={250}>
        {ways}
        <PagePicture
          page={page}
          parts={3}
          className="mx-auto w-full max-w-[400px]"
        />
        <Panel tone="strong" className="flex flex-col gap-1.5">
          <p className="g-small m-0 font-bold">{where}</p>
          <FocusTitle>{title}</FocusTitle>
          <p className="g-body m-0">{t("coloured")}</p>
        </Panel>
        <Saying who={teller} pose="explain" size={150} small>
          {page.bridge}
        </Saying>
        {foot}
      </Screen>
    );

  if (step === "memory")
    return (
      <Screen horizon={200}>
        {ways}
        <Teller who={teller} above={where} title={title} />
        <Panel tone="strong">
          <p className="g-body m-0">{page.memory}</p>
        </Panel>
        {foot}
      </Screen>
    );

  if (step === "question")
    return (
      <Screen horizon={250}>
        {ways}
        {/* smaller beside a field, so that on a phone its button is not under the foot */}
        <Figure who={teller} pose="explain" size={notes.on ? 130 : undefined} />
        <Panel tone="cream" className="flex flex-col gap-1.5">
          <FocusTitle>{tPage("question")}</FocusTitle>
          <p className="g-body m-0">{page.question}</p>
        </Panel>
        {notes.on ? (
          <Panel tone="cream">
            <NoteBox key={position.page} page={position.page} />
          </Panel>
        ) : (
          <Panel className="py-3">
            <p className="g-small m-0 text-center">{tPage("thought")}</p>
          </Panel>
        )}
        {foot}
      </Screen>
    );

  if (step === "thanks" && book?.ending)
    return (
      <Screen horizon={250}>
        {ways}
        <Figure who={teller} pose="celebrate" />
        <Panel tone="strong" className="flex flex-col gap-1.5">
          <p className="g-small m-0 font-bold">
            {book.years ? `${book.title}, ${book.years}` : book.title}
          </p>
          <FocusTitle>{t("finished")}</FocusTitle>
          {/* the account holds no name: the sentence is said without one */}
          <p className="g-body m-0">{thanksOf(book.ending.thanks, null)}</p>
        </Panel>
        {foot}
      </Screen>
    );

  if (step === "letter" && book?.ending) {
    const { letter } = book.ending;
    return (
      <Screen horizon={200}>
        {ways}
        <Panel tone="cream">
          <FocusTitle>
            {t("letterFrom", { name: nameOf(letter.from) })}
          </FocusTitle>
          <p className="g-body mt-3 mb-0">{letter.text}</p>
          <p className="g-body mt-3 mb-0 text-right font-bold">
            {letter.signature}
          </p>
        </Panel>
        {foot}
      </Screen>
    );
  }

  if (step === "opens") {
    const joins = walk.opens.flatMap((unlock) =>
      unlock.kind === "character" ? [unlock.who] : []
    );
    const friend = joins.find(isWho);
    return (
      <Screen horizon={250}>
        {ways}
        {friend && <Figure who={friend} pose="wave" />}
        <Panel tone="strong" className="flex flex-col gap-1.5">
          <FocusTitle>
            {joins.length > 0
              ? t("joins", { name: nameOf(joins[0]) })
              : t("opensTitle")}
          </FocusTitle>
          {joins.length > 0 && (
            <p className="g-body m-0">
              {t("joinsText", { name: nameOf(joins[0]) })}
            </p>
          )}
        </Panel>
        <Panel className="flex flex-col gap-2">
          {walk.opens.map((unlock) => {
            if (unlock.kind === "notebook") {
              const next = walk.story.notebooks.find(
                (one) => one.number === unlock.number
              );
              return next ? (
                <p key={`notebook-${unlock.number}`} className="g-body m-0">
                  {next.years
                    ? t("newNotebookYears", {
                        title: next.title,
                        years: next.years,
                      })
                    : t("newNotebook", { title: next.title })}
                </p>
              ) : null;
            }
            const trail = unlock.kind === "map" ? trailOf(unlock.trail) : null;
            return trail ? (
              <p key={trail.id} className="g-body m-0">
                {t("newTrail", { trail: trail.name[locale] })}
              </p>
            ) : null;
          })}
        </Panel>
        {foot}
      </Screen>
    );
  }

  // a step with nothing to tell: the way on is still there
  return (
    <Screen>
      {ways}
      {foot}
    </Screen>
  );
}

function Figure({
  who,
  pose,
  size = 210,
}: {
  who: Who;
  pose: "explain" | "celebrate" | "wave";
  size?: number;
}) {
  return (
    <div className="g-moment-figure flex justify-center">
      <Character who={who} pose={pose} size={size} />
    </div>
  );
}
