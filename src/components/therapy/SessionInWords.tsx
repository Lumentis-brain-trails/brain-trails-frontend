"use client";

/**
 * A session in plain words, for a clinic's review (backend T6): how good the signal was
 * and this session's named measures, with the reading before beside each one at rest. A
 * game's score has no "before" here: the round before may have been at another level,
 * which is another task (gap L5); the patient's page draws those apart. Read from the
 * patient's timeline, so the words are the same on both pages.
 */

import { useTranslations } from "next-intl";
import { Card } from "@/components/ui";
import { isGameMeasure, isNamed, useMeasureWords } from "@/lib/measures";
import { useTimeline } from "@/lib/therapy";

export function SessionInWords({
  subjectId,
  sessionId,
}: {
  subjectId: string;
  sessionId: string;
}) {
  const t = useTranslations("therapy.words");
  const words = useMeasureWords();
  const timeline = useTimeline(subjectId, true, 52);
  const data = timeline.data;
  if (!data) return null;
  const index = data.sessions.findIndex((s) => s.id === sessionId);
  const session = data.sessions[index];
  if (!session) return null;
  const before = data.sessions
    .slice(0, index)
    .reverse()
    .map((s) => s.measures);
  const show = (key: string, value: number) =>
    words.value(key, value, data.measures.find((m) => m.key === key)?.unit);
  return (
    <Card className="mb-6 space-y-3">
      <h2 className="type-subhead">{t("title")}</h2>
      <p className="text-ink">
        {t(`verdict.${(session.verdict ?? "unknown") as "good"}`)}
      </p>
      <ul className="space-y-1 text-[14px]">
        {Object.entries(session.measures)
          .filter(([key]) => isNamed(key))
          .map(([key, value]) => {
            const previous = isGameMeasure(key)
              ? undefined
              : before.find((m) => key in m)?.[key];
            return (
              <li key={key}>
                <span className="font-medium">{words.name(key)}</span>
                {": "}
                {show(key, value)}
                {previous !== undefined && (
                  <span className="text-ink-3">
                    {" "}
                    {t("before", { value: show(key, previous) })}
                  </span>
                )}
              </li>
            );
          })}
      </ul>
      <p className="type-caption text-ink-3">{t("full")}</p>
    </Card>
  );
}
