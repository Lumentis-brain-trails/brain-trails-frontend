"use client";

/**
 * What the valley's map is, in four short sentences: shown by itself the first time the
 * map is seen in this browser, and under the map for whoever wants it again. A drawing of
 * a valley with somebody walking in it says nothing by itself to a person who has just
 * arrived. How it is moved is said for a finger or for a mouse, whichever is at hand.
 * Twin of the phone app's.
 */
import { useTranslations } from "next-intl";
import { useState } from "react";
import { NAME, type Who } from "@/components/cast/shapes";
import { BigButton, Pill, Sheet } from "@/components/glass";
import { storage } from "@/lib/storage";

const SEEN = "map-explained";

export function MapHelp({
  teller,
  shown,
}: {
  teller: Who;
  /** Whether the map is on screen: it explains itself only then. */
  shown: boolean;
}) {
  const t = useTranslations("story.map");
  const [open, setOpen] = useState(() => shown && storage.get(SEEN) === null);
  const close = () => {
    storage.set(SEEN, "1");
    setOpen(false);
  };
  const name = NAME[teller];
  return (
    <>
      <Pill className="self-center" onClick={() => setOpen(true)}>
        {t("what")}
      </Pill>
      {open && (
        <Sheet title={t("what")} onClose={close}>
          <div className="g-body flex flex-col gap-3">
            <p className="m-0">{t("help.valley", { name })}</p>
            <p className="m-0">{t("help.roads")}</p>
            <p className="m-0">{t("help.page", { name })}</p>
            <p className="m-0 pointer-fine:hidden">{t("help.hands")}</p>
            <p className="m-0 hidden pointer-fine:block">{t("help.mouse")}</p>
          </div>
          <div className="mt-5">
            <BigButton onClick={close}>{t("understood")}</BigButton>
          </div>
        </Sheet>
      )}
    </>
  );
}
