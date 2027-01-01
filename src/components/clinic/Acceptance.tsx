"use client";

/**
 * The list of what the clinic sees, asked once when it is new or changed (step 4.9): a
 * whole screen at the next opening, with a way to put it off. Until it is accepted the
 * headband and the reports wait; the games never do. A list with a line this page has no
 * words for is not shown and cannot be agreed to: only "there is a newer version".
 */
import { useTranslations } from "next-intl";
import { useState } from "react";
import { BigButton, Notice, Panel, SkyHeader } from "@/components/glass";
import { AppScreen } from "@/components/shell/GlassShell";
import {
  type MyClinic,
  isPutOff,
  putOff,
  unknownSees,
  useAcceptSees,
} from "@/lib/clinic";
import { useErrorMessage } from "@/lib/errorMessage";
import { SeesList } from "./SeesList";

/** Whether to ask now: not accepted, and not put off since this tab was opened. */
export function useAsksAcceptance(clinic: MyClinic | undefined): {
  asks: boolean;
  later: () => void;
} {
  const [put, setPut] = useState(false);
  return {
    asks: Boolean(
      clinic?.needs_acceptance && !put && !isPutOff(clinic.sees_version)
    ),
    later: () => {
      setPut(true);
      if (clinic) putOff(clinic.sees_version);
    },
  };
}

/** Instead of a list with a line this page cannot put into words. */
export function NewerVersion() {
  const t = useTranslations("app.accept");
  return <Notice title={t("oldTitle")}>{t("oldText")}</Notice>;
}

/** The button that agrees to `clinic`'s list as it is shown, and what went wrong. */
export function Agree({ clinic }: { clinic: MyClinic }) {
  const t = useTranslations("app.accept");
  const errorMessage = useErrorMessage();
  const accept = useAcceptSees();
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
      <SkyHeader
        above={t("above")}
        title={t("title", { name: clinic.organisation })}
      />
      {unknownSees(clinic.sees) ? (
        <NewerVersion />
      ) : (
        <>
          <Panel tone="strong" className="flex flex-col gap-4">
            <p className="g-body m-0">{t("text")}</p>
            <SeesList sees={clinic.sees} />
          </Panel>
          {/* after the list, not over it: the answer comes once it was read */}
          <Agree clinic={clinic} />
          <BigButton kind="quiet" onClick={onLater}>
            {t("later")}
          </BigButton>
        </>
      )}
    </AppScreen>
  );
}
