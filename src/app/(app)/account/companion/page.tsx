"use client";

/** Who keeps the person company; see `ChooseCompanion`. */
import { useTranslations } from "next-intl";
import { ChooseCompanion } from "@/components/me/Companion";
import { SubPage } from "@/components/me/SubPage";

export default function CompanionPage() {
  const t = useTranslations("app.me.companion");
  return (
    <SubPage title={t("title")} below={t("text")}>
      <ChooseCompanion />
    </SubPage>
  );
}
