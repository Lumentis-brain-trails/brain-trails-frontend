"use client";

/**
 * The first opening (plan V6, sprint 3): the group introduces itself, the person chooses
 * who keeps them company and, where a trial is there to take, how to start. Each step
 * can be left with its default; then Today, one tap from the first game.
 */
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Group } from "@/components/cast/Group";
import { NAME } from "@/components/cast/shapes";
import { lineOf } from "@/components/cast/voice";
import {
  BigButton,
  Foot,
  Notice,
  Panel,
  Screen,
  Ticks,
} from "@/components/glass";
import { ChooseCompanion } from "@/components/me/Companion";
import { FocusTitle, Listen, Moment } from "@/components/moments/Moment";
import { useEntitlements, useStartTrial } from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";
import { useCompanion } from "@/lib/me";
import { useTrainingScreens } from "@/lib/programs";
import { setWelcomed } from "@/lib/welcome";

export default function WelcomePage() {
  const t = useTranslations("app.welcome");
  const tCast = useTranslations("cast");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const [step, setStep] = useState<"group" | "companion" | "start">("group");
  const [now] = useState(() => new Date());
  const companion = useCompanion();
  const entitlements = useEntitlements(useTrainingScreens() === true).data;
  const trial = useStartTrial();
  const offer = entitlements?.trial_available === true;
  const enter = () => {
    setWelcomed();
    router.replace("/today");
  };

  if (step === "group")
    return (
      <Screen key="group" horizon={430} sun={{ x: 0.78, y: 0.2, r: 56 }}>
        {/* all five, as in a photograph: the tall ones behind */}
        <div className="g-welcome-group mt-auto">
          <Group people={["paolo", "rosa"]} size={176} />
          <div className="-mt-[78px]">
            <Group people={["frank", "maria", "laura"]} size={176} />
          </div>
        </div>
        <Panel tone="strong" className="flex flex-col gap-2.5">
          <FocusTitle>{t("title")}</FocusTitle>
          <p className="g-body m-0">{t("text")}</p>
        </Panel>
        <Foot>
          <BigButton onClick={() => setStep("companion")}>
            {t("begin")}
          </BigButton>
        </Foot>
      </Screen>
    );

  if (step === "companion")
    return (
      <Screen key="companion" horizon={170}>
        <Panel tone="strong">
          <FocusTitle>{t("companionTitle")}</FocusTitle>
          <p className="g-body mt-2 mb-0">{t("companionText")}</p>
        </Panel>
        <ChooseCompanion />
        <Foot>
          <BigButton onClick={() => (offer ? setStep("start") : enter())}>
            {t("with", { name: NAME[companion] })}
          </BigButton>
        </Foot>
      </Screen>
    );

  const line = lineOf("welcome", companion, now);
  return (
    <Moment
      key="start"
      moment="welcome"
      who={companion}
      pose="wave"
      title={t("startTitle")}
      text={
        <>
          <b className="g-who mb-1">{NAME[companion]}</b>
          {tCast(line.key)} <Listen line={line.key} />
        </>
      }
      extra={
        <>
          <Panel tone="strong" className="flex flex-col gap-3">
            <h2 className="g-heading m-0">{t("proTitle")}</h2>
            <Ticks items={[t("pro.a"), t("pro.b"), t("pro.c")]} />
            <p className="g-small m-0">{t("proNote")}</p>
          </Panel>
          {trial.isError && (
            <Notice kind="problem">{errorMessage(trial.error)}</Notice>
          )}
        </>
      }
    >
      <BigButton
        onClick={() => trial.mutate(undefined, { onSuccess: enter })}
        disabled={trial.isPending}
      >
        {t("tryPro")}
      </BigButton>
      <BigButton kind="quiet" onClick={enter}>
        {t("free")}
      </BigButton>
    </Moment>
  );
}
