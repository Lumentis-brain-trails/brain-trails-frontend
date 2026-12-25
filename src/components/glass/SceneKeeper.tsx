"use client";

/**
 * Follows the hour and the person's choice of light for the glass scope it is in
 * (`useSceneKeeper` in `lib/look.ts`). It draws nothing.
 */
import { useSceneKeeper } from "@/lib/look";

export function SceneKeeper() {
  useSceneKeeper();
  return null;
}
