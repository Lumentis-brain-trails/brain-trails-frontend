/** "Why trails": six cards read one at a time, and the way back to Me. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test } from "vitest";
import en from "../../../../../messages/en.json";
import it from "../../../../../messages/it.json";
import { GlassRoot } from "@/components/glass";
import { TRAIL_CARDS } from "@/components/trails/art";
import TrailsPage from "./page";

afterEach(cleanup);

const w = en.app.trails;
function open(locale: "en" | "it" = "en") {
  const missing: string[] = [];
  const view = render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === "en" ? en : (it as typeof en)}
      onError={(error) => missing.push(error.message)}
    >
      <GlassRoot>
        <TrailsPage />
      </GlassRoot>
    </NextIntlClientProvider>
  );
  return { ...view, missing };
}
const button = (name: string) => screen.queryByRole("button", { name });
const step = (n: number) => `${n} of ${TRAIL_CARDS.length}`;

test("the six cards in order, one at a time, each with its picture and its place", () => {
  const { container, missing } = open();
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(w.title);
  expect(TRAIL_CARDS).toHaveLength(6);
  TRAIL_CARDS.forEach((card, i) => {
    // this card and no other
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)
    ).toEqual([w.cards[card].title]);
    expect(screen.getByText(w.cards[card].text)).toBeTruthy();
    const pictures = container.querySelectorAll("svg[data-trail-art]");
    expect(pictures).toHaveLength(1);
    expect(pictures[0].getAttribute("data-trail-art")).toBe(card);
    expect(pictures[0].getAttribute("aria-hidden")).toBe("true");
    // where the person is: in words for a reader, and one longer dot of six
    expect(screen.getByRole("status").textContent).toBe(step(i + 1));
    const dots = [...container.querySelectorAll(".g-step")];
    expect(dots.map((d) => d.hasAttribute("data-on"))).toEqual(
      TRAIL_CARDS.map((_, k) => k === i)
    );
    if (i < TRAIL_CARDS.length - 1) fireEvent.click(button(w.next)!);
  });
  expect(missing).toEqual([]);
});

test("Go on and Previous are buttons; the first card has no Previous, the last ends with Done", () => {
  open();
  expect(button(w.previous)).toBeNull();
  expect(button(w.next)).toBeTruthy();
  fireEvent.click(button(w.next)!);
  expect(screen.getByRole("status").textContent).toBe(step(2));
  fireEvent.click(button(w.previous)!);
  expect(screen.getByRole("status").textContent).toBe(step(1));
  expect(button(w.previous)).toBeNull();

  for (let i = 1; i < TRAIL_CARDS.length; i++) fireEvent.click(button(w.next)!);
  expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
    w.cards.honest.title
  );
  // nothing to go on to: the main way out is Done, which leads back to Me
  expect(button(w.next)).toBeNull();
  expect(screen.getByRole("link", { name: w.done }).getAttribute("href")).toBe(
    "/account"
  );
  fireEvent.click(button(w.previous)!);
  expect(screen.getByRole("status").textContent).toBe(step(5));
  expect(screen.queryByRole("link", { name: w.done })).toBeNull();
});

test("another card takes the focus on its title; the page does not when it opens", () => {
  open();
  const title = () => screen.getByRole("heading", { level: 2 });
  expect(document.activeElement).not.toBe(title());
  const go = button(w.next)!;
  go.focus();
  fireEvent.click(go);
  expect(document.activeElement).toBe(title());
  expect(title().textContent).toBe(w.cards.preferred.title);
  // the card is named by its title, for whoever moves by regions
  expect(
    screen.getByRole("region", { name: w.cards.preferred.title })
  ).toBeTruthy();
});

test("the page has the way back to Me and no bar of places", () => {
  open();
  expect(
    screen.getByRole("link", { name: en.glass.back }).getAttribute("href")
  ).toBe("/account");
  expect(screen.queryByRole("navigation")).toBeNull();
});

test.each([
  ["en", en],
  ["it", it],
] as const)(
  "in %s the card before is not called like the way back to Me",
  (locale, words) => {
    open(locale);
    fireEvent.click(button(words.app.trails.next)!);
    // two controls, two names: the pill leaves the page, the button stays on it
    expect(words.app.trails.previous).not.toBe(words.glass.back);
    const back = screen.getAllByRole("link", { name: words.glass.back });
    expect(back).toHaveLength(1);
    expect(back[0].getAttribute("href")).toBe("/account");
    expect(screen.queryByRole("button", { name: words.glass.back })).toBeNull();
    const previous = screen.getAllByRole("button", {
      name: words.app.trails.previous,
    });
    expect(previous).toHaveLength(1);
    fireEvent.click(previous[0]);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      words.app.trails.cards.walked.title
    );
  }
);

test("in Italian every card is written", () => {
  const { missing } = open("it");
  for (const card of TRAIL_CARDS) {
    expect(screen.getByText(it.app.trails.cards[card].text)).toBeTruthy();
    const next = button(it.app.trails.next);
    if (next) fireEvent.click(next);
  }
  expect(screen.getByRole("link", { name: it.app.trails.done })).toBeTruthy();
  expect(missing).toEqual([]);
});
