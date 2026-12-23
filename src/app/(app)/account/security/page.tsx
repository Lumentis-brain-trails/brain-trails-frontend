"use client";

/**
 * The second factor's page, on the three surfaces it can be reached from: under Me, in
 * the working side's account, and on its own for an account that owes it before anything
 * else opens (`mfa: "required"`; `AppShell` draws nothing around it then).
 */
import { useTranslations } from "next-intl";
import { useState } from "react";
import { SecondFactor } from "@/components/account/SecondFactor";
import { Logo } from "@/components/Logo";
import { SubPage } from "@/components/me/SubPage";
import { SupportContacts } from "@/components/SupportContacts";
import { BRAND, Button } from "@/components/ui";
import { useMe } from "@/lib/me";
import { useSignOut } from "@/lib/signOut";
import { useSurface } from "@/lib/surface";

export default function SecurityPage() {
  const t = useTranslations("mfa");
  const surface = useSurface();
  const signOut = useSignOut();
  const mfa = useMe().data?.mfa;
  // it stays the page it was opened as: `mfa` turns "on" while the codes are still here
  const [owed, setOwed] = useState(false);
  if (mfa === "required" && !owed) setOwed(true);

  if (owed)
    return (
      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-5 py-8">
        <header className="flex items-center justify-between gap-4 print:hidden">
          <span className="type-heading flex items-center gap-2">
            <Logo size={36} />
            {BRAND}
          </span>
          <Button variant="ghost" onClick={() => void signOut()}>
            {t("signOut")}
          </Button>
        </header>
        <h1 className="type-title">{t("title")}</h1>
        <SecondFactor
          // a full load: every answer refused until now is asked again
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          onDone={() => window.location.assign("/today")}
        />
        <SupportContacts />
      </main>
    );
  if (surface === null) return null;
  if (surface === "glass")
    return (
      <SubPage title={t("title")} trail={false}>
        <div className="g-cards">
          <SecondFactor />
        </div>
      </SubPage>
    );
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10">
      <h1 className="type-title mb-8">{t("title")}</h1>
      <SecondFactor />
    </main>
  );
}
