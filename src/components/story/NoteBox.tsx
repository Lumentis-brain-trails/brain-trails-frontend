"use client";

/**
 * "And you?": where the person writes their own words beside the companion's.
 *
 * Nobody has to: a page without a note is a whole page. What is written is kept as soon
 * as the field is left, not only when the button is pressed, so nobody loses a memory by
 * going on or by closing the tab. To give a page an empty note is to take the note away.
 * Twin of the phone app's.
 */
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { BigButton, Pill } from "@/components/glass";
import { NOTE_LONGEST, useStoryNotes } from "@/lib/storyNotes";
import { Written } from "./Paper";

/** Give it the page as its `key`: another page starts from its own words. */
export function NoteBox({ page }: { page: number }) {
  const t = useTranslations("story.note");
  const id = useId();
  const { ready, noteOn, waits, save } = useStoryNotes();
  const kept = noteOn(page);
  const [writing, setWriting] = useState(false);
  const draft = useRef<string | null>(null);

  const keep = () => {
    const words = draft.current?.trim();
    draft.current = null;
    if (words !== undefined && words !== kept) save(page, words);
  };
  const last = useRef(keep);
  useEffect(() => {
    last.current = keep;
  });
  // gone on without pressing anything, or the tab closed: what was written is kept
  useEffect(() => {
    const leave = () => last.current();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, []);

  if (!ready) return null;
  if (kept && !writing)
    return (
      <div className="flex flex-col gap-3">
        <Written>{kept}</Written>
        <p className="g-small m-0">{t(waits(page) ? "waits" : "yours")}</p>
        <Pill
          icon="pencil"
          className="self-start"
          onClick={() => setWriting(true)}
        >
          {t("change")}
        </Pill>
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="g-body font-bold">
          {t("label")}
        </label>
        <textarea
          id={id}
          className="g-field g-field-note"
          rows={4}
          maxLength={NOTE_LONGEST}
          aria-describedby={`${id}-hint`}
          defaultValue={kept}
          onChange={(event) => {
            draft.current = event.target.value;
          }}
          // from here the field stays, also once its words are kept
          onFocus={() => setWriting(true)}
          onBlur={keep}
        />
        <span id={`${id}-hint`} className="g-small">
          {t("hint")}
        </span>
      </div>
      <BigButton
        onClick={() => {
          keep();
          setWriting(false);
        }}
      >
        {t("save")}
      </BigButton>
    </div>
  );
}
