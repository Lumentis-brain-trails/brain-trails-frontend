"use client";

/**
 * "Why trails": how the brain's pathways are like mountain trails, in six cards read one
 * at a time, each with its picture (`components/trails/`). It explains the image the
 * whole app is built on and promises nothing: the last card says what is known and what
 * is still being studied.
 *
 * One card and one way on per screen, as in the welcome, which reads the same cards. The
 * page has no bar of places: a card with its picture needs that room to be read without
 * scrolling on a phone, and the way back is at the top of every card.
 */
import { useTranslations } from "next-intl";
import { SubPage } from "@/components/me/SubPage";
import { useWayBack } from "@/components/me/WayBack";
import { TrailCards } from "@/components/trails/TrailCards";

export default function TrailsPage() {
  const t = useTranslations("app.trails");
  const back = useWayBack("/account");
  return (
    <SubPage title={t("title")} bar={false}>
      <TrailCards done={{ onClick: back }} doneLabel={t("done")} />
    </SubPage>
  );
}
