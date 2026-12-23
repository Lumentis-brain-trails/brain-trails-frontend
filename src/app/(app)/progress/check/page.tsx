"use client";

/** The monthly check: today's session runner, on rounds that keep the same step. */
import { TodaySession } from "@/components/training/TodaySession";
import { Screen } from "@/components/glass";
import { useTrainingScreens } from "@/lib/programs";

export default function CheckPage() {
  const on = useTrainingScreens();
  if (!on) return <Screen>{null}</Screen>;
  return <TodaySession backHref="/progress" mode="check" />;
}
