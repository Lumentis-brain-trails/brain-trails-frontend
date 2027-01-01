"use client";

/**
 * The recorded lines (plan V6, 3.8): a voice for what the cast says and how a game is
 * played, on tap, never by itself.
 *
 * Only files, never the browser's own speech. None is recorded yet: `VOICES` is empty,
 * and a line without a file has no button. To add one, put
 * `public/voices/<locale>/<key>.mp3` in the app and its key here.
 */
import { useLocale } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

/** Locale -> the keys of the lines with a file (`cast.lines...`, without `cast.`). */
export const VOICES: Record<string, ReadonlySet<string>> = {};

/** Where a line's file is, or null while it has none. */
export function voiceUrl(
  locale: string,
  key: string,
  voices: Record<string, ReadonlySet<string>> = VOICES
): string | null {
  const language = locale.split("-")[0];
  return voices[language]?.has(key)
    ? `/voices/${language}/${encodeURIComponent(key)}.mp3`
    : null;
}

export interface Player {
  playing: boolean;
  toggle(): void;
}

/**
 * The player of one line, its file fetched as soon as the line is on screen so a tap is
 * heard at once. Null while there is no file. It stops when its screen goes.
 */
export function useVoice(
  key: string,
  voices: Record<string, ReadonlySet<string>> = VOICES
): Player | null {
  const url = voiceUrl(useLocale(), key, voices);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!url) return;
    const player = new Audio();
    player.preload = "auto";
    player.src = url;
    const stopped = () => setPlaying(false);
    player.addEventListener("ended", stopped);
    player.addEventListener("pause", stopped);
    player.addEventListener("error", stopped);
    audio.current = player;
    return () => {
      player.pause();
      player.removeAttribute("src");
      audio.current = null;
      setPlaying(false);
    };
  }, [url]);

  const toggle = useCallback(() => {
    const player = audio.current;
    if (!player) return;
    if (!player.paused) return player.pause();
    player.currentTime = 0;
    setPlaying(true);
    player.play().catch(() => setPlaying(false));
  }, []);

  return url ? { playing, toggle } : null;
}
