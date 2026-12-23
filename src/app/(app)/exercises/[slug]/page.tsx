"use client";

/** One game, played on its own; see `ExercisePlay`. */
import { useSearchParams } from "next/navigation";
import { use } from "react";
import { ExercisePlay } from "@/components/training/ExercisePlay";
import { levelParam } from "@/lib/exercises/catalogue";

export default function ExercisePage({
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
      backHref="/exercises"
    />
  );
}
