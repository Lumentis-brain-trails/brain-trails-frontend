import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import "./globals.css";
import { FONTS } from "./fonts";
import { Providers } from "./providers";
import { SCENE_BOOT_SCRIPT } from "@/lib/scene";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";

/** The description search engines and link previews show, in the reader's language. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return {
    title: { default: "Brain Trails", template: "%s · Brain Trails" },
    description: t("description"),
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfbfd" },
    { media: "(prefers-color-scheme: dark)", color: "#07090e" },
  ],
};

/**
 * Root layout. The app's faces (`./fonts`) ride on <html> as CSS variables; globals.css
 * gives each its job: the sans to everything read or pressed, the serif to the desk's
 * titles.
 *
 * The inline scripts set `data-theme` and `data-scene` before the body paints, so the
 * stored appearance never flashes the other one and the person's room opens in its
 * moment of the day (`lib/scene.ts`); `suppressHydrationWarning` covers exactly those
 * attributes, which the server cannot know.
 *
 * `NextIntlClientProvider` hands client components the locale and messages that
 * `src/i18n/request.ts` resolved for this request; `lang` follows it, so screen readers
 * and the browser's own translation offer read the page in the right language.
 */
export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`h-full ${FONTS}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: SCENE_BOOT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider>
          <Providers>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
