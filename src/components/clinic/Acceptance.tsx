"use client";

/**
 * The list of what the clinic sees, asked once when it is new or changed (step 4.9): a
 * whole screen at the next opening, with a way to put it off. Until it is accepted the
 * headband and the reports wait; the games never do.
 */
import { useTranslations } from "next-intl";
import { useState } from "react";
import { BigButton, Foot, Notice, Panel, SkyHeader } from "@/components/glass";
import { FocusTitle } from "@/components/moments/Moment";
import { AppScreen } from "@/components/shell/GlassShell";
import { type MyClinic, unknownSees, useAcceptSees } from "@/lib/clinic";
import { useErrorMessage } from "@/lib/errorMessage";
import { SeesList } from "./SeesList";

const LATER = "bt-sees-later";

function putOff(version: string): boolean {
  try {
    return window.sessionStorage.getItem(LATER) === version;
  } catch {
    return false;
  }
}

/** Whether to ask now: not accepted, and not put off since this tab was opened. */
export function useAsksAcceptance(clinic: MyClinic | undefined): {
  asks: boolean;
  later: () => void;
} {
  const [put, setPut] = useState(false);
  return {
    asks: Boolean(
      clinic?.needs_acceptance && !put && !putOff(clinic.sees_version)
    ),
    later: () => {
      setPut(true);
      try {
        window.sessionStorage.setItem(LATER, clinic?.sees_version ?? "");
      } catch {
        // storage blocked: put off for as long as this screen lives
      }
    },
  };
}

/** The button that agrees to `clinic`'s list as it is shown, and what went wrong. */
export function Agree({ clinic }: { clinic: MyClinic }) {
  const t = useTranslations("app.accept");
  const errorMessage = useErrorMessage();
  const accept = useAcceptSees();
  if (unknownSees(clinic.sees))
    return <Notice title={t("oldTitle")}>{t("oldText")}</Notice>;
  return (
    <>
      {accept.isError && (
        <Notice kind="problem">{errorMessage(accept.error)}</Notice>
      )}
      <BigButton
        onClick={() => accept.mutate(clinic.sees_version)}
        disabled={accept.isPending}
      >
        {t("agree")}
      </BigButton>
    </>
  );
}

export function Acceptance({
  clinic,
  onLater,
}: {
  clinic: MyClinic;
  onLater: () => void;
}) {
  const t = useTranslations("app.accept");
  return (
    <AppScreen horizon={170}>
      <SkyHeader above={clinic.organisation} title={t("above")} />
      <Panel tone="strong" className="flex flex-col gap-4">
        <FocusTitle>{t("title", { name: clinic.organisation })}</FocusTitle>
        <p className="g-body m-0">{t("text")}</p>
        <SeesList sees={clinic.sees} />
      </Panel>
      <Foot>
        <Agree clinic={clinic} />
        <BigButton kind="quiet" onClick={onLater}>
          {t("later")}
        </BigButton>
      </Foot>
    </AppScreen>
  );
}
