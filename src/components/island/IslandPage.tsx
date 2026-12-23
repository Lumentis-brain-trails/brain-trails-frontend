"use client";

/**
 * The island's page, for whoever trains, alone or followed by a clinic.
 *
 * The API knows the space the person trains in and answers 404 where the island is off:
 * the address then leads to Today, and no text mentions it (gap L25). That is why
 * somebody who typed the address sees nothing until the answer, while whoever came by a
 * link sees that it is being drawn.
 */
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMe } from "@/lib/me";
import { IslandScreen } from "./IslandScreen";
import { islandProblem, useIsland } from "./useIsland";
import { useIslandDoor } from "./useIslandDoor";

export function IslandPage() {
  const router = useRouter();
  const me = useMe().data;
  const door = useIslandDoor();
  const island = useIsland();
  const off = island.isError && islandProblem(island.error) === "off";
  useEffect(() => {
    if (off) router.replace("/today");
  }, [off, router]);
  if (off || !me || (island.isPending && !door)) return null;
  return <IslandScreen person={me.id} back="/account" />;
}
