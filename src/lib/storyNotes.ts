// Copied from brain-trails-app/src/lib/storyNotes.ts by `npm run twins`: the app is the source.
// Never edited here.
/**
 * The person's own words beside the story's pages (backend V6-0014).
 *
 * On each page the companion asks something about the person's life. Who feels like it
 * writes a note, and it stands beside the page in the diary. It is theirs alone: no
 * carer, no clinic and no number of the app reads it.
 *
 * A note is kept on the device the moment it is written and sent when there is a
 * connection, so words are never lost to a bad line. Until it is sent it is what the
 * screens show. What waits is somebody's (`lib/whose.ts`), like the rounds
 * (`roundOutbox.ts`).
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";

import { ApiRequestError, api } from "@/lib/api";
import { useFeature } from "@/lib/features";
import { storage } from "@/lib/storage";
import { accountHere } from "@/lib/whose";

export interface StoryNote {
  /** The story's page, counted from its first. */
  page: number;
  text: string;
  updated_at: string;
}

/** The backend's longest note. */
export const NOTE_LONGEST = 2000;
export const NOTES_QUERY_KEY = ["me", "story-notes"] as const;

const KEY = "story-notes-held";

interface HeldNote {
  page: number;
  /** Empty: the note is to be taken away. */
  text: string;
  account: string | null;
}

const read = () => storage.getJson<HeldNote[]>(KEY, []);
const isMine = (note: HeldNote) => note.account === accountHere();

const listeners = new Set<() => void>();
let version = 0;

function write(notes: HeldNote[]): void {
  if (notes.length === 0) storage.remove(KEY);
  else storage.setJson(KEY, notes);
  version += 1;
  for (const listener of listeners) listener();
}

/** Keep what the person wrote on a page, in place of what waited for it before. */
export function holdNote(page: number, text: string): void {
  const others = read().filter((note) => !(note.page === page && isMine(note)));
  write([...others, { page, text, account: accountHere() }]);
}

/** Forget what the account here holds (sign-out). Another person's stays theirs. */
export function clearNotes(): void {
  write(read().filter((note) => !isMine(note)));
}

/** A refusal of the words themselves; a server without notes yet is not one. */
function isRefused(error: unknown): boolean {
  return error instanceof ApiRequestError && [400, 422].includes(error.status);
}

let flight: Promise<boolean> | null = null;

/** Send what waits, one attempt at a time. True when something was sent. */
export function deliverNotes(): Promise<boolean> {
  flight ??= (async () => {
    const account = accountHere();
    let sent = false;
    for (const note of read().filter(isMine)) {
      // somebody else signed in while the one before was on its way: not theirs to send
      if (accountHere() !== account) return sent;
      try {
        const path = `me/story-notes/${note.page}`;
        if (note.text) await api.put(path, { text: note.text }, { lostSignIn: "throw" });
        else await api.delete(path, undefined, { lostSignIn: "throw" });
        sent = true;
      } catch (error) {
        if (!isRefused(error)) return sent;
      }
      // words written meanwhile on the same page stay for the next try
      write(
        read().filter(
          (kept) =>
            !(
              kept.page === note.page &&
              kept.text === note.text &&
              kept.account === account
            )
        )
      );
    }
    return sent;
  })().finally(() => {
    flight = null;
  });
  return flight;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The person's notes, and how one is written. `on` is false where there are none to write. */
export function useStoryNotes() {
  const on = useFeature("story_notes");
  const client = useQueryClient();
  const query = useQuery({
    queryKey: NOTES_QUERY_KEY,
    queryFn: () => api.get<StoryNote[]>("me/story-notes"),
    enabled: on,
  });
  useSyncExternalStore(
    subscribe,
    () => version,
    () => 0
  );
  const held = on ? read().filter(isMine) : [];
  const save = useCallback(
    (page: number, text: string) => {
      holdNote(page, text.trim().slice(0, NOTE_LONGEST));
      void deliverNotes().then((sent) => {
        if (sent) void client.invalidateQueries({ queryKey: NOTES_QUERY_KEY });
      });
    },
    [client]
  );
  return {
    on,
    /** The notes were read, or never could be: what a page shows will not change alone. */
    ready: !query.isPending || query.fetchStatus !== "fetching",
    noteOn: (page: number): string =>
      held.find((note) => note.page === page)?.text ??
      query.data?.find((note) => note.page === page)?.text ??
      "",
    /** Kept on this device only, for now. */
    waits: (page: number): boolean => held.some((note) => note.page === page),
    save,
  };
}
