"use client";

/**
 * The island's page while the shell has no glass of its own: the scope, the flag of the
 * current workspace (`island`), and who is looking. When the shell brings a `GlassRoot`
 * and the bar, use `IslandScreen` straight and drop this.
 */
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { GlassRoot } from "@/components/glass";
import { useCurrentWorkspace, useWorkspaceConfig } from "@/lib/workspace";
import { IslandScreen } from "./IslandScreen";

export function IslandPage({ home }: { home: string }) {
  const router = useRouter();
  const workspace = useCurrentWorkspace();
  const config = useWorkspaceConfig();
  const on = config.data?.features?.island;
  // off is absent: the address leads home and no text mentions the island (gap L25)
  useEffect(() => {
    if (config.isError || on === false) router.replace(home);
  }, [config.isError, home, on, router]);
  if (!workspace || on !== true) return null;
  return (
    <GlassRoot>
      <IslandScreen person={workspace.id} home={home} />
    </GlassRoot>
  );
}
