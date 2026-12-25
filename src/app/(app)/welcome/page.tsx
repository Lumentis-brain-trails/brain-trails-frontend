"use client";

/**
 * The first opening, before the app itself (plan V6, sprint 3; the phone app's
 * `WelcomeScreen` is the same, in the same order): the group says hello, six cards tell
 * why trails, a trial is offered where there is one, and last of all the person picks
 * who comes along. Every step can be left as it is; it is shown once, and leads to
 * Today, one tap from the first game.
 */
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Character } from "@/components/cast/Character";
import { NAME, WHO } from "@/components/cast/shapes";
import {
  BackPill,
  BigButton,
  Foot,
  Notice,
  Panel,
  Pill,
  Screen,
  SkyHeader,
  Ticks,
} from "@/components/glass";
import { ChooseCompanion } from "@/components/me/Companion";
import { FocusTitle } from "@/components/moments/Moment";
import { TrailCards } from "@/components/trails/TrailCards";
import { useEntitlements, useStartTrial } from "@/lib/entitlements";
import { useErrorMessage } from "@/lib/errorMessage";
import { useCompanion, useMe } from "@/lib/me";
import { useTrainingScreens } from "@/lib/programs";
import { setWelcomed } from "@/lib/welcome";

type Step = "group" | "trails" | "start" | "companion";

export default function WelcomePage() {
  const t = useTranslations("app.welcome");
  const tTrails = useTranslations("app.trails");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const [step, setStep] = useState<Step>("group");
  const companion = useCompanion();
  const entitlements = useEntitlements(useTrainingScreens() === true).data;
  const trial = useStartTrial();
  // a clinic's patient has no plan to choose: the clinic's licence decides
  const patient = useMe().data?.is_client === true;
  const offer = entitlements?.trial_available === true && !patient;
  const enter = () => {
    setWelcomed();
    router.replace("/today");
  };
  const afterTrails = () => setStep(offer ? "start" : "companion");

  if (step === "group")
    return (
      <Screen key="group" horizon={300} spread>
        <Pill className="self-end" onClick={enter}>
          {t("skipAll")}
        </Pill>
        {/* five across the narrowest phone, shoulder to shoulder */}
        <div className="g-welcome-group">
          {WHO.map((who, i) => (
            <Character
              key={who}
              who={who}
              pose={i % 2 === 0 ? "wave" : "rest"}
              size={170}
            />
          ))}
        </div>
        <Panel tone="strong" className="flex flex-col gap-2.5">
          <FocusTitle>{t("title")}</FocusTitle>
          <p className="g-body m-0">{t("text")}</p>
        </Panel>
        <Foot>
          <BigButton onClick={() => setStep("trails")}>{t("begin")}</BigButton>
        </Foot>
      </Screen>
    );

  if (step === "trails")
    return (
      // one column to read, a phone's width, as the same cards have under Me
      <Screen key="trails" horizon={200} className="max-w-[560px]">
        <div className="flex flex-wrap justify-between gap-2.5">
          <BackPill onClick={() => setStep("group")} home={false} />
          <Pill onClick={afterTrails}>{t("skip")}</Pill>
        </div>
        <SkyHeader title={tTrails("title")} />
        <TrailCards done={{ onClick: afterTrails }} doneLabel={t("go")} />
      </Screen>
    );

  if (step === "companion")
    return (
      <Screen key="companion" horizon={170}>
        <BackPill
          onClick={() => setStep(offer ? "start" : "trails")}
          home={false}
        />
        <Panel tone="strong">
          <FocusTitle>{t("companionTitle")}</FocusTitle>
          <p className="g-body mt-2 mb-0">{t("companionText")}</p>
        </Panel>
        <ChooseCompanion />
        <Foot>
          <BigButton onClick={enter}>
            {t("with", { name: NAME[companion] })}
          </BigButton>
        </Foot>
      </Screen>
    );

  return (
    <Screen key="start" horizon={200}>
      <BackPill onClick={() => setStep("trails")} home={false} />
      <SkyHeader title={t("startTitle")} />
      <Panel tone="strong" className="flex flex-col gap-3">
        <h2 className="g-heading m-0">{t("proTitle")}</h2>
        <Ticks items={[t("pro.a"), t("pro.b"), t("pro.c")]} />
        <p className="g-small m-0">{t("proNote")}</p>
      </Panel>
      {trial.isError && (
        <Notice kind="problem">{errorMessage(trial.error)}</Notice>
      )}
      <Foot>
        <BigButton
          onClick={() =>
            trial.mutate(undefined, { onSuccess: () => setStep("companion") })
          }
          disabled={trial.isPending}
        >
          {t("tryPro")}
        </BigButton>
        <BigButton
          kind="quiet"
          onClick={() => setStep("companion")}
          disabled={trial.isPending}
        >
          {t("free")}
        </BigButton>
      </Foot>
    </Screen>
  );
}
