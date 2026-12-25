"use client";

/**
 * The two questions at home, before a session of the program (plan V6, L29): how one
 * feels and how one slept. Both can be left; so can the page.
 */
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { ContextFields } from "@/components/context/ContextFields";
import { Character } from "@/components/cast/Character";
import { BackPill, BigButton, Foot, Panel, Screen } from "@/components/glass";
import { useCompanion } from "@/lib/me";
import {
  type ContextAnswers,
  homeItems,
  useContextVariables,
} from "@/lib/context";
import { FocusTitle } from "./Moment";

export function QuestionsMoment({
  onDone,
  onBack,
}: {
  /** The answers; null when the person skipped, or when there is nothing to ask. */
  onDone: (answers: ContextAnswers | null) => void;
  /** To the session's first screen: nothing has started yet. */
  onBack: () => void;
}) {
  const t = useTranslations("app.questions");
  const who = useCompanion();
  const list = useContextVariables();
  const [answers, setAnswers] = useState<ContextAnswers>({});
  const items = list.data ? homeItems(list.data.items) : null;
  // the session never depends on them: with no list, or none marked for home, it goes on
  const nothing = list.isError || items?.length === 0;
  useEffect(() => {
    if (nothing) onDone(null);
  }, [nothing, onDone]);
  if (nothing || !items)
    return (
      <Screen>
        <BackPill onClick={onBack} />
      </Screen>
    );
  return (
    <Screen horizon={250}>
      <BackPill onClick={onBack} />
      <div className="g-moment-figure flex justify-center">
        <Character who={who} pose="explain" size={170} />
      </div>
      <Panel tone="strong" className="flex flex-col gap-6">
        <div>
          <FocusTitle>{t("title")}</FocusTitle>
          <p className="g-small mt-1 mb-0">{t("text")}</p>
        </div>
        <div className="g-cards">
          <ContextFields
            items={items}
            answers={answers}
            onChange={setAnswers}
          />
        </div>
      </Panel>
      <Foot>
        <BigButton onClick={() => onDone(answers)}>{t("go")}</BigButton>
        <BigButton kind="quiet" onClick={() => onDone(null)}>
          {t("skip")}
        </BigButton>
      </Foot>
    </Screen>
  );
}
