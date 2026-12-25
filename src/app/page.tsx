import { getTranslations } from "next-intl/server";
import { Group } from "@/components/cast/Group";
import { WHO } from "@/components/cast/shapes";
import { Backdrop, BigButton, GlassRoot } from "@/components/glass";
import { Logo } from "@/components/Logo";
import { BRAND } from "@/components/ui";
import Link from "next/link";

/**
 * The entry screen (rebuilt 2026-12-23, boards *App-Inizio* and *Web-Accedi*): the
 * app's own landscape, the name, one line about what it is, the two ways in, and the five
 * people who keep company along the path, standing on the first hill.
 */
export default async function Home() {
  const t = await getTranslations("public");
  return (
    <GlassRoot className="relative isolate flex min-h-[100svh] flex-col overflow-hidden text-ink">
      <Backdrop fixed horizon={400} sun={{ x: 0.24, y: 0.62, r: 150 }} />
      <header className="g-on-sky flex h-20 items-center gap-2.5 px-6 md:px-10">
        <Logo size={44} />
        <span className="g-heading">{BRAND}</span>
      </header>
      <main className="grid flex-1 grid-cols-[minmax(0,1fr)] items-end gap-6 px-6 pb-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:px-10">
        <div className="g-on-sky flex min-w-0 flex-col gap-5 self-start pt-2 md:pt-6">
          <h1 className="g-title m-0 max-w-[16ch] text-[clamp(2.1rem,5vw,3.2rem)] leading-[1.1]">
            {t("landing.title")}
          </h1>
          {/* three of them fit a phone; all five stand on a wide window */}
          <div className="flex justify-center md:hidden" aria-hidden>
            <Group people={WHO.slice(0, 3)} size={190} />
          </div>
          <div className="hidden justify-start md:flex" aria-hidden>
            <Group people={WHO} size={300} />
          </div>
        </div>
        <div
          data-tone="strong"
          className="g-panel flex min-w-0 flex-col gap-4 self-center p-7 sm:p-8"
        >
          <p className="g-body m-0">{t("landing.tagline")}</p>
          <BigButton href="/login">{t("landing.signIn")}</BigButton>
          <BigButton kind="quiet" href="/register">
            {t("landing.createAccount")}
          </BigButton>
          <Link
            href="/download"
            className="g-body flex min-h-11 items-center justify-center text-center font-semibold underline underline-offset-4"
          >
            {t("landing.app")}
          </Link>
        </div>
      </main>
      <footer className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-4 pt-4 pb-5 font-semibold text-(--g-ink) g-small">
        <span>{t("footer.nonClinical")}</span>
        <span aria-hidden>·</span>
        <Link href="/privacy" className="underline underline-offset-4">
          {t("footer.privacy")}
        </Link>
      </footer>
    </GlassRoot>
  );
}
