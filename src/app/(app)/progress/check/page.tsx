"use client";

/** The monthly check: today's session runner, on rounds that keep the same step. */
import { TodaySession } from "@/components/training/TodaySession";
import { Screen } from "@/components/glass";
import { WayBack } from "@/components/me/WayBack";
import { useTrainingScreens } from "@/lib/programs";

export default function CheckPage() {
  const on = useTrainingScreens();
  if (!on)
    return (
      <Screen>
        <WayBack href="/progress" />
      </Screen>
    );
  return <TodaySession backHref="/progress" mode="check" />;
}
