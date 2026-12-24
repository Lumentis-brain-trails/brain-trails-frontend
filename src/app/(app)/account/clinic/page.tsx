"use client";

/**
 * Who follows me (plan V6, sprint 4): the clinic, its carers, what they see, and the
 * two switches that are the person's own (gap L24): stop the headband, stop being
 * followed. Each says what happens before it does it.
 */
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Agree, NewerVersion } from "@/components/clinic/Acceptance";
import { SeesList } from "@/components/clinic/SeesList";
import {
  BigButton,
  Initials,
  Notice,
  Panel,
  SectionTitle,
  Sheet,
} from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { useFormatLocale } from "@/i18n/formatLocale";
import {
  type MyClinic,
  unknownSees,
  useLeaveClinic,
  useMyClinic,
  useStopHeadband,
} from "@/lib/clinic";
import { useErrorMessage } from "@/lib/errorMessage";
import { ApiRequestError } from "@/lib/api";
import { formatLongDate } from "@/lib/format";

export default function ClinicPage() {
  const t = useTranslations("app.clinic");
  const errorMessage = useErrorMessage();
  const clinic = useMyClinic();
  const none =
    clinic.error instanceof ApiRequestError && clinic.error.status === 404;
  return (
    <SubPage title={t("title")}>
      {none && <Notice>{t("none")}</Notice>}
      {clinic.isError && !none && (
        <Notice kind="problem">{errorMessage(clinic.error)}</Notice>
      )}
      {clinic.data && <Follows clinic={clinic.data} />}
    </SubPage>
  );
}

function Follows({ clinic }: { clinic: MyClinic }) {
  const t = useTranslations("app.clinic");
  const locale = useFormatLocale();
  const errorMessage = useErrorMessage();
  const [asking, setAsking] = useState<"headband" | "leave" | null>(null);
  const headband = useStopHeadband();
  const leave = useLeaveClinic();
  const stopped = clinic.headband_stopped_at !== null;
  const name = clinic.organisation;
  const close = () => {
    setAsking(null);
    headband.reset();
    leave.reset();
  };
  const act = asking === "headband" ? headband : leave;

  return (
    <>
      <Panel as="section" className="flex flex-col gap-3">
        <SectionTitle>{name}</SectionTitle>
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {clinic.carers.map((carer, i) => (
            <li key={i} className="flex items-center gap-3">
              <Initials name={carer ?? name} size={48} />
              <b className="g-body min-w-0">{carer ?? t("someone")}</b>
            </li>
          ))}
        </ul>
        {clinic.carers.length === 0 && (
          <p className="g-body m-0">{t("noCarer")}</p>
        )}
      </Panel>

      <Panel as="section" tone="strong" className="flex flex-col gap-3">
        <SectionTitle>{t("sees")}</SectionTitle>
        {unknownSees(clinic.sees) ? (
          <NewerVersion />
        ) : (
          <>
            <SeesList sees={clinic.sees} />
            <p className="g-small m-0">{t("notSees")}</p>
            {clinic.needs_acceptance ? (
              <Agree clinic={clinic} />
            ) : (
              clinic.accepted_at && (
                <p className="g-small m-0">
                  {t("accepted", {
                    date: formatLongDate(clinic.accepted_at, locale),
                  })}
                </p>
              )
            )}
          </>
        )}
      </Panel>

      <Panel as="section" className="flex flex-col gap-3">
        <SectionTitle>{t("headband.title")}</SectionTitle>
        <p className="g-body m-0">
          {t(stopped ? "headband.isStopped" : "headband.isOn")}
        </p>
        <BigButton kind="quiet" onClick={() => setAsking("headband")}>
          {t(stopped ? "headband.start" : "headband.stop")}
        </BigButton>
      </Panel>

      <Panel as="section" className="flex flex-col gap-3">
        <SectionTitle>{t("leave.title")}</SectionTitle>
        <p className="g-body m-0">{t("leave.about", { name })}</p>
        <BigButton kind="quiet" onClick={() => setAsking("leave")}>
          {t("leave.ask", { name })}
        </BigButton>
      </Panel>

      {asking && (
        <Sheet
          title={
            asking === "leave"
              ? t("leave.confirmTitle", { name })
              : t(stopped ? "headband.startTitle" : "headband.stopTitle")
          }
          onClose={close}
        >
          <div className="flex flex-col gap-4">
            <p className="g-body m-0">
              {asking === "leave"
                ? t("leave.confirmText", { name })
                : t(stopped ? "headband.startText" : "headband.stopText", {
                    name,
                  })}
            </p>
            {act.isError && (
              <Notice kind="problem">{errorMessage(act.error)}</Notice>
            )}
            {/* leaving things as they are comes first, as in the phone app */}
            <BigButton kind="quiet" onClick={close}>
              {t("keep")}
            </BigButton>
            <BigButton
              disabled={act.isPending}
              onClick={() =>
                asking === "headband"
                  ? headband.mutate(!stopped, { onSuccess: close })
                  : leave.mutate(undefined, {
                      // a full load: the account is another one now, in every list
                      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                      onSuccess: () => window.location.assign("/today"),
                    })
              }
            >
              {asking === "leave"
                ? t("leave.confirm")
                : t(stopped ? "headband.start" : "headband.stop")}
            </BigButton>
          </div>
        </Sheet>
      )}
    </>
  );
}
