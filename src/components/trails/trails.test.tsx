/** The pictures of "Why trails" and the note of a session's pause. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import en from "../../../messages/en.json";
import { IntlEn } from "@/i18n/testing";
import { BETWEEN_NOTES, noteFor } from "@/lib/trailNotes";
import { TrailArt } from "./TrailArt";
import { TrailNote } from "./TrailNote";
import { TRAIL_CARDS, TRAIL_SCENES, brambleStrokes } from "./art";

afterEach(cleanup);

const w = en.app.trails;

test.each(TRAIL_CARDS)(
  "the picture of %s draws its scene, flat and unspoken",
  (card) => {
    const { container } = render(<TrailArt card={card} />);
    const svg = container.querySelector("svg")!;
    const scene = TRAIL_SCENES[card];
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("viewBox")).toBe("0 0 320 170");
    // own art only: shapes, no picture from elsewhere, no gradient, no words
    expect(
      svg.querySelector("image, use, linearGradient, radialGradient")
    ).toBeNull();
    expect(svg.textContent).toBe("");
    expect(svg.innerHTML).not.toMatch(/NaN|undefined|url\(/);

    const dotted = [...svg.querySelectorAll("[stroke-dasharray]")];
    expect(dotted).toHaveLength(scene.trails.length);
    scene.trails.forEach(({ d, kind }, i) => {
      expect(dotted[i].getAttribute("d")).toBe(d);
      expect(dotted[i].getAttribute("stroke-dasharray")).toBe("0 11");
      // a trail that is closing is drawn smaller and paler, not in another colour
      expect(Number(dotted[i].getAttribute("opacity"))).toBe(
        kind === "clear" ? 1 : 0.5
      );
      expect(Number(dotted[i].getAttribute("stroke-width"))).toBe(
        kind === "clear" ? 5 : 3.5
      );
    });
    expect(dotted[0]?.parentElement?.getAttribute("stroke-linecap")).toBe(
      "round"
    );
    expect(svg.querySelectorAll("circle")).toHaveLength(scene.sun ? 1 : 0);
    expect(svg.querySelectorAll(".g-trail-bramble path")).toHaveLength(
      scene.brambles.flatMap((b) => brambleStrokes(b.x, b.y, b.size)).length
    );
    // a mark is a group of its own: a post, a cairn of three stones, a signpost
    const marks = [...svg.children].filter(
      (node) => node.tagName === "g" && !node.hasAttribute("stroke")
    );
    expect(marks).toHaveLength(scene.marks.length);
    scene.marks.forEach(({ kind }, i) =>
      expect(marks[i].children).toHaveLength(kind === "post" ? 2 : 3)
    );
  }
);

test("a note between two games: its title and one sentence, and no way out of the session", () => {
  const date = new Date(2026, 11, 24, 10);
  const { container } = render(
    <IntlEn>
      <TrailNote position={2} date={date} />
    </IntlEn>
  );
  const note = noteFor(date, 2);
  expect(BETWEEN_NOTES).toContain(note);
  expect(
    screen.getByRole("heading", { level: 2, name: w.note.title })
  ).toBeTruthy();
  expect(screen.getByText(w.notes[note])).toBeTruthy();
  expect(
    container
      .querySelector("[data-trail-note]")
      ?.getAttribute("data-trail-note")
  ).toBe(note);
  expect(screen.queryByRole("link")).toBeNull();
});

test("the note at the end is the closing one, with the way to Why trails when asked", () => {
  render(
    <IntlEn>
      <TrailNote position="end" more />
    </IntlEn>
  );
  expect(screen.getByText(w.notes.h)).toBeTruthy();
  expect(
    screen.getByRole("link", { name: w.note.more }).getAttribute("href")
  ).toBe("/account/trails");
});
