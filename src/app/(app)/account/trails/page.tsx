"use client";

/**
 * "Why trails": how the brain's pathways are like mountain trails, in six cards read one
 * at a time, each with its picture (`components/trails/`). It explains the image the
 * whole app is built on and promises nothing: the last card says what is known and what
 * is still being studied.
 *
 * One card and one way on per screen, as in the welcome. The page has no bar of places:
 * a card with its picture needs that room to be read without scrolling on a phone, and
 * the way back to Me is at the top of every card. Going to another card puts the focus
 * on its title, so a screen reader says the new card and a keyboard goes on from it.
 */
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { BigButton, Foot, Panel } from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { TrailArt } from "@/components/trails/TrailArt";
import { TRAIL_CARDS } from "@/components/trails/art";

const BUTTON = "mx-0 w-auto flex-auto";

export default function TrailsPage() {
  const t = useTranslations("app.trails");
  const [index, setIndex] = useState(0);
  const panel = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  // not when the page opens: the browser has just put the focus where a new page has it
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    title.current?.focus({ preventScroll: true });
    // with the largest text a card is longer than the screen: the new one from its top
    panel.current?.scrollIntoView?.({ block: "nearest" });
  }, [index]);
  const show = (to: number) => {
    moved.current = true;
    setIndex(to);
  };
  const card = TRAIL_CARDS[index];
  const total = TRAIL_CARDS.length;
  return (
    <SubPage title={t("title")} bar={false}>
      <Panel
        ref={panel}
        as="section"
        tone="strong"
        aria-labelledby="trail-card"
        className="flex flex-col gap-2"
      >
        <TrailArt card={card} className="g-trail-art" />
        <div className="g-steps" aria-hidden>
          {TRAIL_CARDS.map((each, i) => (
            <span
              key={each}
              className="g-step"
              data-on={i === index || undefined}
            />
          ))}
        </div>
        <h2
          ref={title}
          id="trail-card"
          tabIndex={-1}
          className="g-heading m-0"
          // not a control: it holds the focus without the ring drawn around one
          style={{ outline: "none" }}
        >
          {t(`cards.${card}.title`)}
        </h2>
        <p className="g-body m-0">{t(`cards.${card}.text`)}</p>
      </Panel>
      <p role="status" className="sr-only">
        {t("step", { n: index + 1, total })}
      </p>
      <Foot>
        {/* when the two do not fit one line, the way on stays on top */}
        <div className="flex flex-wrap-reverse gap-2.5">
          {index > 0 && (
            <BigButton
              kind="quiet"
              className={BUTTON}
              onClick={() => show(index - 1)}
            >
              {t("previous")}
            </BigButton>
          )}
          {index < total - 1 ? (
            <BigButton className={BUTTON} onClick={() => show(index + 1)}>
              {t("next")}
            </BigButton>
          ) : (
            <BigButton className={BUTTON} href="/account">
              {t("done")}
            </BigButton>
          )}
        </div>
      </Foot>
    </SubPage>
  );
}
