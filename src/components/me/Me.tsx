"use client";

/**
 * Me (plan V6, guide 02 §3): how the person likes the app, who follows them, their
 * plan, their data; and for whoever also works, the way to the clinic or to the admin's
 * pages. A row for something this account does not have is absent (gap L25).
 */
import { useTranslations } from "next-intl";
import { Portrait } from "@/components/cast/Character";
import { NAME } from "@/components/cast/shapes";
import { BigButton, ListRow, Rows, SkyHeader } from "@/components/glass";
import { AppScreen } from "@/components/shell/GlassShell";
import { useIslandDoor } from "@/components/island/useIslandDoor";
import { OrgSwitch, useSeats } from "@/components/shell/OrgSwitch";
import { SupportContacts } from "@/components/SupportContacts";
import { useMyClinic } from "@/lib/clinic";
import { atLeast, useEntitlements } from "@/lib/entitlements";
import { useFeature } from "@/lib/features";
import { useFrankPrefs } from "@/lib/frankMessages";
import { useCompanion, useMe } from "@/lib/me";
import { useMyMessages } from "@/lib/messages";
import { useSignOut } from "@/lib/signOut";
import { useStatisticsDoor } from "@/lib/statistics";

export function Me() {
  const t = useTranslations("app.me");
  const tClinic = useTranslations("app.clinic");
  const tNav = useTranslations("shell.nav");
  const tMfa = useTranslations("mfa");
  const tTier = useTranslations("plan.tier");
  const tIsland = useTranslations("island");
  const tTrails = useTranslations("app.trails");
  const tStatistics = useTranslations("statistics");
  const signOut = useSignOut();
  const me = useMe().data;
  const client = me?.shell === "client";
  const companion = useCompanion();
  const plan = useEntitlements().data;
  const clinic = useMyClinic().data;
  const messages = useMyMessages().data;
  const engagement = useFeature("engagement");
  const reminders = useFrankPrefs(engagement).data;
  const organisations = useFeature("workspaces_multi");
  const seats = useSeats();
  const island = useIslandDoor();
  // open, or Pro's to tell a Free person about; a patient is told of no plan
  const statistics = useStatisticsDoor();
  const history =
    me?.is_client === true || (plan !== undefined && atLeast(plan.tier, "pro"));

  // somebody's patient works nowhere; anybody else may ask for a clinic of their own
  const others = client
    ? []
    : [
        ...(organisations
          ? [{ href: "/account/open-clinic", title: t("askClinic") }]
          : []),
        ...(me?.role === "admin"
          ? [{ href: "/admin", title: tNav("admin") }]
          : []),
      ];

  return (
    <AppScreen horizon={250}>
      <SkyHeader
        title={t("title")}
        below={
          me && (
            <span className="break-words">
              {t("signedInAs", { email: me.email })}
            </span>
          )
        }
        figure={
          <span className="mb-4 block rounded-full bg-white p-1">
            <Portrait who={companion} size={84} />
          </span>
        }
        height={120}
      />
      {/* on a wide window it stands at the foot of the places */}
      {seats.length > 0 && (
        <div className="g-narrow">
          <OrgSwitch />
        </div>
      )}
      <Rows label={t("likes")} heading>
        <ListRow
          title={t("companion.row")}
          value={NAME[companion]}
          href="/account/companion"
        />
        <ListRow title={t("look.row")} href="/account/look" />
        {/* why the app speaks of trails: for everybody, a clinic's patient included */}
        <ListRow title={tTrails("row")} href="/account/trails" />
        {reminders?.enabled && (
          <ListRow title={t("reminders.row")} href="/account/reminders" />
        )}
      </Rows>
      {(clinic || messages?.enabled) && (
        <Rows label={t("clinicGroup")} heading>
          {clinic && (
            <ListRow
              title={tClinic("row")}
              value={clinic.organisation}
              href="/account/clinic"
            />
          )}
          {messages?.enabled && (
            <ListRow title={t("messages")} href="/messages" />
          )}
        </Rows>
      )}
      <Rows label={t("account")} heading>
        {!client && plan?.enabled && (
          <ListRow
            title={t("plan.row")}
            value={tTier(plan.tier)}
            href="/account/plan"
          />
        )}
        {history && (
          <ListRow title={t("sessions.row")} href="/account/sessions" />
        )}
        {(statistics === "open" || (statistics === "pro" && !client)) && (
          <ListRow
            title={tStatistics("row")}
            value={statistics === "pro" ? tStatistics("withPro") : undefined}
            href="/account/statistics"
          />
        )}
        {island && <ListRow title={tIsland("title")} href="/island" />}
        {me?.mfa && (
          <ListRow
            title={tMfa("row")}
            value={tMfa(me.mfa === "on" ? "state.on" : "state.off")}
            href="/account/security"
          />
        )}
        <ListRow title={t("data.row")} href="/account/data" />
      </Rows>
      {others.length > 0 && (
        <Rows label={t("others")} heading>
          {others.map((s) => (
            <ListRow key={s.href} title={s.title} href={s.href} />
          ))}
        </Rows>
      )}
      <SupportContacts look="glass" />
      <BigButton kind="quiet" onClick={() => void signOut()}>
        {t("signOut")}
      </BigButton>
    </AppScreen>
  );
}
