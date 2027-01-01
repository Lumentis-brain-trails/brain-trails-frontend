"use client";

/**
 * How the app looks for this person: the text size and the light, kept in this browser,
 * and the language, kept on the account. The light is the moment of the day the
 * landscape is in: by the hour, or one of the three held (`lib/scene.ts`).
 */
import { useTranslations } from "next-intl";
import { Panel, SectionTitle, Segments } from "@/components/glass";
import { TEXT_SIZES } from "@/components/glass/GlassRoot";
import { SubPage } from "@/components/me/SubPage";
import { useLanguage } from "@/components/LanguageSwitch";
import { type AppLocale, LOCALES, LOCALE_NAMES } from "@/i18n/locales";
import {
  setLightChoice,
  setTextSize,
  useLightChoice,
  useTextSize,
} from "@/lib/look";

export default function LookPage() {
  const t = useTranslations("app.me.look");
  const tText = useTranslations("glass.text");
  const text = useTextSize();
  const light = useLightChoice();
  const { current, choose } = useLanguage(true);
  return (
    <SubPage title={t("title")}>
      <Panel as="section" className="flex flex-col gap-3">
        <SectionTitle>{tText("legend")}</SectionTitle>
        <Segments
          legend={tText("legend")}
          value={text}
          onChange={setTextSize}
          options={TEXT_SIZES.map((size) => ({
            value: size,
            label: tText(size),
          }))}
        />
        <p className="g-body m-0">{t("sample")}</p>
      </Panel>
      <Panel as="section" className="flex flex-col gap-3">
        <SectionTitle>{t("light")}</SectionTitle>
        <Segments
          legend={t("light")}
          value={light}
          onChange={setLightChoice}
          options={[
            { value: "system", label: t("follow") },
            { value: "day", label: t("day") },
            { value: "sunset", label: t("sunset") },
            { value: "evening", label: t("night") },
          ]}
        />
      </Panel>
      <Panel as="section" className="flex flex-col gap-3">
        <SectionTitle>{t("language")}</SectionTitle>
        <Segments
          legend={t("language")}
          value={current as AppLocale}
          onChange={choose}
          options={LOCALES.map((locale) => ({
            value: locale,
            label: LOCALE_NAMES[locale],
          }))}
        />
      </Panel>
    </SubPage>
  );
}
