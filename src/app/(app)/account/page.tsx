"use client";

/**
 * The account, on the two surfaces: "Me" for the person who trains (`components/me`),
 * the plain page of cards for a clinic, a laboratory, a school, an admin.
 */
import { useTranslations } from "next-intl";
import { DataCards } from "@/components/account/DataCards";
import { FrankMessagesCard } from "@/components/account/FrankMessagesCard";
import { InvitationsCard } from "@/components/account/InvitationsCard";
import { LanguageCard } from "@/components/account/LanguageCard";
import { PlanCard } from "@/components/account/PlanCard";
import { SchoolCard } from "@/components/account/SchoolCard";
import { Me } from "@/components/me/Me";
import { Card, KeyValue, SectionTitle, Skeleton } from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { useFeature } from "@/lib/features";
import { useMe } from "@/lib/me";
import { useSurface } from "@/lib/surface";

export default function AccountPage() {
  const surface = useSurface();
  if (surface === null) return null;
  return surface === "glass" ? <Me /> : <PlainAccount />;
}

function PlainAccount() {
  const t = useTranslations("account");
  const locale = useFormatLocale();
  const schoolsOn = useFeature("schools");
  const multiOn = useFeature("workspaces_multi");
  const entitlementsOn = useFeature("entitlements");
  const engagementOn = useFeature("engagement");
  const me = useMe();

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="type-title mb-8">{t("title")}</h1>
      <div className="space-y-8">
        <section>
          <SectionTitle>{t("access.title")}</SectionTitle>
          <Card inset>
            {me.data ? (
              <>
                <KeyValue label={t("access.email")} value={me.data.email} />
                <KeyValue
                  label={t("access.role")}
                  value={
                    me.data.role === "admin"
                      ? t("access.roleAdmin")
                      : t("access.roleParticipant")
                  }
                />
                <KeyValue
                  label={t("access.memberSince")}
                  value={new Date(me.data.created_at).toLocaleDateString(
                    locale,
                    { dateStyle: "long" }
                  )}
                />
              </>
            ) : (
              <div className="space-y-2 p-5">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-1/3" />
              </div>
            )}
          </Card>
        </section>

        <section>
          <LanguageCard />
        </section>

        {entitlementsOn && <PlanCard />}
        {multiOn && <InvitationsCard />}
        {schoolsOn && (
          <section>
            <SchoolCard />
          </section>
        )}
        {engagementOn && <FrankMessagesCard />}
        <DataCards />
      </div>
    </main>
  );
}
