/**
 * Whether the way to the island is shown: only when it leads somewhere (gap L25).
 *
 * The island belongs to the space the person trains in, which for somebody's patient is
 * the clinic's, and no browser can read that space's flags. So the answer is the
 * backend's, on the one small call that already looks at that space:
 * `GET /landscape/status`, `island` (true when the flag is on there, the plan or the
 * carer opens it) with `epoch` (null while there is no map). A backend without `island`
 * leaves what the app can work out by itself: somebody who trains alone, by the flags of
 * their own space and their plan. A patient then has no link, never a dead one.
 */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { type Tier, useOwnTier } from "@/lib/entitlements";
import { useFeature } from "@/lib/features";
import type { LandscapeStatus } from "@/lib/landscapeStatus";
import { useMe } from "@/lib/me";
import { useWorkspaceConfig } from "@/lib/workspace";

/** The status as an older backend may still give it. */
type DoorStatus = Omit<LandscapeStatus, "island"> &
  Partial<Pick<LandscapeStatus, "island">>;

export function islandIsThere({
  status,
  patient,
  flag,
  tier,
}: {
  status: DoorStatus | undefined;
  /** Somebody's patient; undefined while it is not known. */
  patient: boolean | undefined;
  /** `island` in the flags of the person's own space. */
  flag: boolean | undefined;
  tier: Tier | null;
}): boolean {
  if (!status || status.epoch === null) return false;
  if (status.island !== undefined) return status.island;
  return patient === false && flag === true && tier === "premium";
}

export function useIslandDoor(): boolean {
  // off in the whole environment: nothing is asked
  const somewhere = useFeature("island");
  const me = useMe();
  const status = useQuery({
    queryKey: ["landscape-status"],
    queryFn: () =>
      api.get<DoorStatus>("landscape/status"),
    enabled: somewhere,
    // a database read: kept, never polled (backend decision 0014)
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const flag = useWorkspaceConfig().data?.features?.island;
  const tier = useOwnTier();
  return (
    somewhere &&
    islandIsThere({
      status: status.data,
      patient: me.data && me.data.is_client === true,
      flag,
      tier,
    })
  );
}
