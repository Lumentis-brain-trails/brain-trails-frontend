"use client";

/**
 * Playing today (plan V6, sprint 3): the program's session for whoever has a program,
 * with the headband when they chose it (`?headband=1`), else the trail's games one after
 * the other. Whoever is on Free with an old link to the session plays the trail's games.
 */
import { useSearchParams } from "next/navigation";
import { TodaySession } from "@/components/training/TodaySession";
import { TrailSession } from "@/components/training/TrailSession";
import { Screen } from "@/components/glass";
import { WayBack } from "@/components/me/WayBack";
import { useTrainingScreens, useTrainingView } from "@/lib/programs";
import { useState } from "react";

export default function TodaySessionPage() {
  const headband = useSearchParams().get("headband") === "1";
  const on = useTrainingScreens();
  const view = useTrainingView(on === true);
  // decided once: a program read again while a session is played changes nothing
  const [kind, setKind] = useState<"program" | "trail" | null>(null);
  if (kind === null) {
    if (on === false) setKind("trail");
    else if (view.kind === "free" || view.kind === "waiting") setKind("trail");
    // an error too: the session's own screen says it and lets the person try again
    else if (on === true && view.kind !== "loading") setKind("program");
    return (
      <Screen>
        <WayBack href="/today" />
      </Screen>
    );
  }
  return kind === "program" ? (
    <TodaySession backHref="/today" headband={headband} />
  ) : (
    <TrailSession backHref="/today" />
  );
}
