"use client";

/**
 * Me (plan V6, guide 02 §3): how the person likes the app, who follows them, their
 * plan, their data; and for whoever has the headband or another role, the way to those
 * pages. A row for something this account does not have is absent (gap L25).
 */
import { useTranslations } from "next-intl";
import { Character } from "@/components/cast/Character";
import { NAME } from "@/components/cast/shapes";
import { sectionsFor } from "@/components/shell/sections";
import { ListRow, Rows, SectionTitle, SkyHeader } from "@/components/glass";
import { AppScreen } from "@/components/shell/GlassShell";
import { useIslandDoor } from "@/components/island/useIslandDoor";
import { OrgSwitch, useSeats } from "@/components/shell/OrgSwitch";
import { SupportContacts } from "@/components/SupportContacts";
import { useMyClinic } from "@/lib/clinic";
import { atLeast, useEntitlements, useOwnTier } from "@/lib/entitlements";
import { useFeature } from "@/lib/features";
import { hhmm, useFrankPrefs } from "@/lib/frankMessages";
import { useTextSize } from "@/lib/look";
import { useCompanion, useMe } from "@/lib/me";
import { useMyMessages } from "@/lib/messages";
import { useTrainingScreens } from "@/lib/programs";
import { taughtSchools } from "@/lib/schools";
import { useSignOut } from "@/lib/signOut";
import { useWorkspaces } from "@/lib/workspace";

export function Me() {
  const t = useTranslations("app.me");
  const tClinic = useTranslations("app.clinic");
  const tNav = useTranslations("shell.nav");
  const tText = useTranslations("glass.text");
  const tMfa = useTranslations("mfa");
  const tTier = useTranslations("plan.tier");
  const tIsland = useTranslations("island");
  const signOut = useSignOut();
  const me = useMe().data;
  const client = me?.shell === "client";
  const companion = useCompanion();
  const text = useTextSize();
  const screens = useTrainingScreens() === true;
  const tier = useOwnTier();
  const plan = useEntitlements(screens && me !== undefined && !client).data;
  const clinic = useMyClinic().data;
  const messages = useMyMessages().data;
  const engagement = useFeature("engagement");
  const reminders = useFrankPrefs(engagement).data;
  const live = useFeature("live");
  const neurofeedback = useFeature("neurofeedback") && live;
  const schools = useFeature("schools");
  const teaches = taughtSchools(useWorkspaces().data).length > 0 && schools;
  const seats = useSeats();
  const island = useIslandDoor();
  const history = client || (tier !== null && atLeast(tier, "pro"));

  const headband =
    !client && tier === "premium"
      ? sectionsFor("personal", { neurofeedback, tier }).filter(
          (s) => s.key !== "home"
        )
      : [];
  const others = client
    ? []
    : [
        ...(teaches ? [{ href: "/school", key: "school" } as const] : []),
        ...(schools ? [{ href: "/learning", key: "learning" } as const] : []),
        ...(me?.role === "admin"
          ? [{ href: "/admin", key: "admin" } as const]
          : []),
      ];

  return (
    <AppScreen horizon={250}>
      <SkyHeader
        above={me && <span className="break-all">{me.email}</span>}
        title={t("title")}
        figure={<Character who={companion} pose="intro" size={170} />}
        height={150}
      />
      {/* on a wide window it stands at the foot of the places */}
      {seats.length > 0 && (
        <div className="g-narrow">
          <OrgSwitch />
        </div>
      )}
      <Rows label={t("likes")}>
        <ListRow
          title={t("companion.row")}
          value={NAME[companion]}
          href="/account/companion"
        />
        <ListRow
          title={t("look.row")}
          value={tText(text)}
          href="/account/look"
        />
        {reminders?.enabled && (
          <ListRow
            title={t("reminders.row")}
            value={hhmm(reminders.at)}
            href="/account/reminders"
          />
        )}
      </Rows>
      {(clinic || messages?.enabled) && (
        <Rows label={t("clinicGroup")}>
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
      <Rows label={t("account")}>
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
      {headband.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionTitle className="g-on-sky px-1">{t("headband")}</SectionTitle>
          <Rows label={t("headband")}>
            {headband.map((s) => (
              <ListRow key={s.href} title={tNav(s.key)} href={s.href} />
            ))}
          </Rows>
        </section>
      )}
      {others.length > 0 && (
        <Rows label={t("others")}>
          {others.map((s) => (
            <ListRow key={s.href} title={tNav(s.key)} href={s.href} />
          ))}
        </Rows>
      )}
      <SupportContacts look="glass" />
      <Rows>
        <ListRow title={t("signOut")} onClick={() => void signOut()} />
      </Rows>
    </AppScreen>
  );
}
