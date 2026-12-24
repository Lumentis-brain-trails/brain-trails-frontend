"use client";

/**
 * What the clinic gave the person to run besides the program, under today's session and
 * never instead of it (gap L3, step 4.3). Nothing when nothing is assigned, or where
 * assignments are off.
 *
 * A row each, on one panel: its name, whose it is and how long it takes. The rest (what
 * it is, the carer's note, by when, how many times, what is needed) and the button that
 * starts it are one press away, on a sheet. As a card each, with all of that written
 * out, one assignment alone pushed Today past a phone's screen; a row leaves the day's
 * session, the week and the assignment in sight together, and nothing is left unsaid.
 */
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useFormatLocale } from "@/i18n/formatLocale";
import { BigButton, GlassIcon, Rows, Sheet } from "@/components/glass";
import { api } from "@/lib/api";
import { useFeature } from "@/lib/features";
import { formatDate } from "@/lib/format";
import { useMe } from "@/lib/me";
import { useOfficialTexts } from "@/lib/protocol/official";
import { type MyAssignment, isLate, runsLeft } from "@/lib/subjects";

/**
 * The person's assignments; none for whoever is nobody's patient (nothing is asked).
 * Today reads it too, to keep the session's card short when there is something under it.
 */
export function useAssigned(): MyAssignment[] {
  const on = useFeature("assignments");
  const patient = useMe().data?.is_client === true;
  const list = useQuery({
    queryKey: ["me", "assignments"],
    queryFn: () => api.get<MyAssignment[]>("me/assignments"),
    enabled: on && patient,
  });
  return list.data ?? [];
}

export function Assigned() {
  const list = useAssigned();
  const [open, setOpen] = useState<string | null>(null);
  const shown = list.find((a) => a.id === open);
  if (list.length === 0) return null;
  return (
    <>
      <Rows>
        {list.map((a) => (
          <AssignedRow key={a.id} given={a} onOpen={() => setOpen(a.id)} />
        ))}
      </Rows>
      {shown && <AssignedSheet given={shown} onClose={() => setOpen(null)} />}
    </>
  );
}

const minutesOf = (a: MyAssignment) =>
  Math.max(1, Math.round(a.est_duration_s / 60));

function useShown(a: MyAssignment) {
  return useOfficialTexts().card({
    title: a.title,
    summary: a.summary,
    slug: a.slug,
    visibility: a.visibility,
  });
}

/** One assignment in a line: the headband's mark, its name, whose it is, how long. */
function AssignedRow({
  given: a,
  onOpen,
}: {
  given: MyAssignment;
  onOpen: () => void;
}) {
  const t = useTranslations("app.assigned");
  const shown = useShown(a);
  const line = `${t("from", { name: a.organisation })} · ${t("minutes", { minutes: minutesOf(a) })}`;
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      // the two lines, said as two
      aria-label={`${shown.title}, ${line}`}
      onClick={onOpen}
      className="g-row pressable"
    >
      <span className="g-band-mark" aria-hidden>
        <GlassIcon name="headband" />
      </span>
      <span className="g-row-words">
        <b className="g-body">{shown.title}</b>
        <span>{line}</span>
      </span>
      <GlassIcon name="next" size={22} className="g-band-next" />
    </button>
  );
}

/** Everything about one assignment, and the button that starts it. */
function AssignedSheet({
  given: a,
  onClose,
}: {
  given: MyAssignment;
  onClose: () => void;
}) {
  const t = useTranslations("app.assigned");
  const locale = useFormatLocale();
  const shown = useShown(a);
  const left = runsLeft(a);
  const facts = [
    a.due_at && t("due", { date: formatDate(a.due_at, locale) }),
    left !== null && t("left", { left }),
  ].filter(Boolean);
  return (
    <Sheet title={shown.title} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p className="g-small m-0 font-bold">
          {`${t("from", { name: a.organisation })} · ${t("minutes", { minutes: minutesOf(a) })}`}
        </p>
        {shown.summary && <p className="g-body m-0">{shown.summary}</p>}
        {a.note && <p className="g-body m-0">{a.note}</p>}
        {facts.length > 0 && <p className="g-small m-0">{facts.join(" · ")}</p>}
        {a.due_at && isLate(a.due_at) && (
          <p className="g-small m-0">{t("late")}</p>
        )}
        <p className="g-small m-0">{t("needs")}</p>
        <BigButton icon="headband" href={`/today/run/${a.id}`}>
          {t("start")}
        </BigButton>
      </div>
    </Sheet>
  );
}
