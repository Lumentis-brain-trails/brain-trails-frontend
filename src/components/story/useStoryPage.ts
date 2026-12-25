"use client";

/**
 * The story, for a page that is nothing without it (a page of the notebook, all the
 * notebooks, a game still being built): null while it is not known, and whoever has no
 * story is led to Today, which has everything they have.
 */
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useStory } from "@/lib/story";

export function useStoryPage(exists = true) {
  const view = useStory();
  const router = useRouter();
  const none = view.kind === "none" || !exists;
  useEffect(() => {
    if (none) router.replace(exists ? "/today" : "/path");
  }, [none, exists, router]);
  return view.kind === "story" && exists ? view : null;
}
