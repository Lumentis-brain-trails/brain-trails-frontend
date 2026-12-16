"use client";

/**
 * One exercise of a clinic patient's program, played from the client shell (plan V5
 * C3); see `ExercisePlay`. Back and Done lead to `/my`.
 */
import { useSearchParams } from "next/navigation";
import { use } from "react";
import { ExercisePlay } from "@/components/training/ExercisePlay";
import { levelParam } from "@/lib/exercises/catalogue";

export default function MyExercisePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const search = useSearchParams();
  return (
    <ExercisePlay
      slug={slug}
      version={search.get("v")}
      level={levelParam(search.get("level"))}
      backHref="/my"
    />
  );
}
