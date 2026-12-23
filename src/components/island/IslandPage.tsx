"use client";

/**
 * The island's page while the shells have no glass of their own: the scope, whether the
 * island is on, and who is looking. When a shell brings a `GlassRoot` and the bar, use
 * `IslandScreen` straight and drop this.
 *
 * Off is absent (gap L25): the address leads home and no text mentions the island.
 */
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { GlassRoot } from "@/components/glass";
import { api } from "@/lib/api";
import type { UserInfo } from "@/lib/types";
import { useCurrentWorkspace, useWorkspaceConfig } from "@/lib/workspace";
import { IslandScreen } from "./IslandScreen";
import { islandProblem, useIsland } from "./useIsland";

function useHomeWhen(off: boolean, home: string) {
  const router = useRouter();
  useEffect(() => {
    if (off) router.replace(home);
  }, [home, off, router]);
}

/** In a personal space: the flag of the current workspace. */
export function IslandPage({ home }: { home: string }) {
  const workspace = useCurrentWorkspace();
  const config = useWorkspaceConfig();
  const on = config.data?.features?.island;
  useHomeWhen(config.isError || on === false, home);
  if (!workspace || on !== true) return null;
  return (
    <GlassRoot>
      <IslandScreen person={workspace.id} home={home} />
    </GlassRoot>
  );
}

/**
 * For somebody's patient. Their account may hold no workspace at all, so there is no flag
 * to read here: the API knows the clinic, and answers 404 where the island is off.
 */
export function PatientIslandPage({ home }: { home: string }) {
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api.get<UserInfo>("auth/me"),
    staleTime: 60_000,
    retry: false,
  });
  const island = useIsland();
  const off = island.isError && islandProblem(island.error) === "off";
  useHomeWhen(off, home);
  if (off || !me.data || island.isPending) return null;
  return (
    <GlassRoot>
      <IslandScreen person={me.data.id} home={home} />
    </GlassRoot>
  );
}
