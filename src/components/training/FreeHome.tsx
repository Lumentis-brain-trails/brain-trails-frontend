"use client";

/**
 * Free's home (plan V5 C3, decision of 2026-12-07): exercises only. Since 2026-12-15
 * the exercises are the picture-book games of APK 0.2, and their home is the APK's
 * trail (`Trail`): today's three games with the screen's one main button, the week's
 * stamp card, every game a stop to play freely. Then, quietly, what Pro adds.
 */
import type { MyEntitlements } from "@/lib/entitlements";
import { Trail } from "./Trail";
import { WhatProAdds } from "./WhatProAdds";

export function FreeHome({ entitlements }: { entitlements: MyEntitlements }) {
  return (
    <div className="flex flex-col gap-12">
      <Trail />
      <WhatProAdds entitlements={entitlements} />
    </div>
  );
}
