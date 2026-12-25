"use client";

/**
 * The frame of the person who trains: the glass look with their choices, and the bar
 * with their places, which every screen shows through `AppScreen`: the places themselves
 * at any width, the pages inside them (`inner`) only in a wide window.
 *
 * The bar is drawn once it is known which places exist for this account, so nothing in
 * it appears late or goes away. Where the answer takes long (a poor line, the service
 * down) it is drawn with the places that are everybody's: nobody is left on a screen
 * without a way to Today. A carer who also trains has their way back to the clinic
 * here (`OrgSwitch`), as the clinic's column has one to this side.
 */
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { BottomBar, GlassRoot, Screen } from "@/components/glass";
import { Logo } from "@/components/Logo";
import { BRAND } from "@/components/ui";
import { useOwnTier } from "@/lib/entitlements";
import { useDeliveries } from "@/lib/useDeliveries";
import { useFeature } from "@/lib/features";
import { useTextSize } from "@/lib/look";
import { useTrainingScreens, useTrainingView } from "@/lib/programs";
import type { Surface } from "@/lib/surface";
import { OrgSwitch } from "./OrgSwitch";
import { isPlace, placesFor } from "./places";

/** How long the bar waits to know the person's places, in milliseconds. */
const BAR_WAIT = 1500;

const Bar = createContext<React.ReactNode>(null);

export function GlassShell({
  surface,
  children,
}: {
  surface: Surface | null;
  children: React.ReactNode;
}) {
  const t = useTranslations("app.places");
  const pathname = usePathname();
  const text = useTextSize();
  const screens = useTrainingScreens() === true;
  const exercises = useFeature("exercises");
  const tier = useOwnTier();
  const view = useTrainingView(screens && surface === "glass");
  useDeliveries(surface === "glass");
  const known = surface !== null && (!screens || view.kind !== "loading");
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), BAR_WAIT);
    return () => clearTimeout(timer);
  }, []);
  const places =
    (known || (waited && surface !== null)) &&
    placesFor({
      tier: screens ? tier : null,
      program: view.kind === "program" || view.kind === "waiting",
      exercises,
    });
  return (
    <GlassRoot text={text}>
      <Bar.Provider
        value={
          places && (
            <BottomBar
              brand={
                <span className="g-heading flex items-center gap-2 px-3 py-2">
                  <Logo size={34} />
                  {BRAND}
                </span>
              }
              person={<OrgSwitch />}
              places={places.map((place) => ({
                href: place.href,
                label: t(place.key),
                icon: place.icon,
                current: isPlace(place, pathname),
              }))}
            />
          )
        }
      >
        {children}
      </Bar.Provider>
    </GlassRoot>
  );
}

/**
 * A screen with the person's places under it. An `inner` page, reached from a place and
 * left by its own Back, has them only where they stand beside it (a wide window), as in
 * the phone app.
 */
export function AppScreen({
  inner = false,
  ...props
}: Omit<React.ComponentProps<typeof Screen>, "bar" | "barWhenWide"> & {
  inner?: boolean;
}) {
  return <Screen {...props} bar={useContext(Bar)} barWhenWide={inner} />;
}
