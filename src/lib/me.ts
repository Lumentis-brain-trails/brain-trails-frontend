"use client";

/** The signed-in account, one cached request for every screen that asks. */
import { useQuery } from "@tanstack/react-query";
import { learnAccount } from "@/lib/account";
import { api } from "@/lib/api";
import type { UserInfo } from "@/lib/types";
import { type Who, WHO } from "@/components/cast/shapes";

export const ME_QUERY_KEY = ["me"] as const;

/** Who is signed in, asked of the server; what is kept in this browser learns it too. */
export function readMe(): Promise<UserInfo> {
  return learnAccount(() => api.get<UserInfo>("auth/me"));
}

export function useMe() {
  return useQuery({
    queryKey: ME_QUERY_KEY,
    queryFn: readMe,
    staleTime: 60_000,
    retry: false,
  });
}

/** Who the person chose to be accompanied by; Frank until they choose. */
export function useCompanion(): Who {
  const chosen = useMe().data?.companion;
  return WHO.find((who) => who === chosen) ?? "frank";
}
