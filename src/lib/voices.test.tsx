import { act, cleanup, renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import { VOICES, useVoice, voiceUrl } from "./voices";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <NextIntlClientProvider locale="it" messages={{}}>
    {children}
  </NextIntlClientProvider>
);

class FakeAudio extends EventTarget {
  static made: FakeAudio[] = [];
  preload = "";
  src = "";
  paused = true;
  currentTime = 0;
  constructor() {
    super();
    FakeAudio.made.push(this);
  }
  play = vi.fn(async () => {
    this.paused = false;
  });
  pause = vi.fn(() => {
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  });
  removeAttribute() {}
}

test("no line is recorded yet: there is no player, and no other voice in its place", () => {
  const speak = vi.fn();
  vi.stubGlobal("speechSynthesis", { speak });
  expect(Object.values(VOICES).flatMap((keys) => [...keys])).toEqual([]);
  const { result } = renderHook(() => useVoice("lines.hello.frank.a"), {
    wrapper,
  });
  expect(result.current).toBeNull();
  expect(speak).not.toHaveBeenCalled();
});

test("a recorded line is fetched before the tap, plays on it, and stops with its screen", async () => {
  vi.stubGlobal("Audio", FakeAudio);
  FakeAudio.made = [];
  const voices = { it: new Set(["a line"]) };
  const { result, unmount } = renderHook(() => useVoice("a line", voices), {
    wrapper,
  });
  const [audio] = FakeAudio.made;
  expect(audio).toMatchObject({
    preload: "auto",
    src: "/voices/it/a%20line.mp3",
  });
  expect(audio.play).not.toHaveBeenCalled();
  await act(async () => result.current!.toggle());
  expect(result.current!.playing).toBe(true);
  act(() => result.current!.toggle());
  expect(result.current!.playing).toBe(false);
  unmount();
  expect(audio.pause).toHaveBeenCalled();
});

test("a line with a file in one language has none in the other", () => {
  const voices = { it: new Set(["x"]) };
  expect(voiceUrl("it-IT", "x", voices)).toBe("/voices/it/x.mp3");
  expect(voiceUrl("en", "x", voices)).toBeNull();
});
