"use client";

/**
 * One page's own safety net: a page that breaks says so in its place, and the rest of the
 * app goes on working. In the person's room it has their bar of places, as in the phone
 * app; on the working side it is the site's own error page.
 */
import { useTranslations } from "next-intl";
import { useParams, usePathname } from "next/navigation";
import { useEffect } from "react";
import GlobalError from "@/app/error";
import { BigButton, Notice } from "@/components/glass";
import { AppScreen } from "@/components/shell/GlassShell";
import { reportError } from "@/lib/clientErrors";
import { useSurface } from "@/lib/surface";
import { routePattern } from "@/lib/usage";

export default function PageError(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("app.broken");
  const tNav = useTranslations("glass.nav");
  const surface = useSurface();
  const { error, reset } = props;
  const page = routePattern(usePathname(), useParams());
  useEffect(() => {
    // in the browser console for whoever opens it, and to whoever has to fix it
    console.error(error);
    reportError(error, "screen", page);
  }, [error, page]);
  if (surface !== "glass") return <GlobalError {...props} />;
  return (
    <AppScreen horizon={220}>
      <Notice kind="problem" title={t("title")}>
        {t("text")}
      </Notice>
      <BigButton onClick={reset}>{t("again")}</BigButton>
      <BigButton kind="quiet" href="/today">
        {tNav("home")}
      </BigButton>
    </AppScreen>
  );
}
