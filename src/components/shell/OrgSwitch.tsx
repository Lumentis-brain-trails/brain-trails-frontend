"use client";

/**
 * From one's own training to the clinic or laboratory where one works. Seen only by
 * whoever has a seat there; the way back is on the rail.
 */
import { useTranslations } from "next-intl";
import { Pill } from "@/components/glass";
import { useFeature } from "@/lib/features";
import {
  type Workspace,
  isUsable,
  selectWorkspace,
  useWorkspaces,
} from "@/lib/workspace";

/** The organisations this account can work in; none while they are off. */
export function useSeats(): Workspace[] {
  const multi = useFeature("workspaces_multi");
  const workspaces = useWorkspaces().data;
  if (!multi || !Array.isArray(workspaces)) return [];
  return workspaces.filter((w) => w.kind !== "personal" && isUsable(w));
}

/** Work in `workspace` from now on. A full load: no list may show the old one's rows. */
export function switchTo(workspace: Workspace, home: "/home" | "/today"): void {
  selectWorkspace(workspace.id);
  window.location.assign(home);
}

export function OrgSwitch() {
  const t = useTranslations("app.switch");
  const seats = useSeats();
  if (seats.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {seats.map((w) => (
        <Pill
          key={w.id}
          icon="people"
          className="g-pill-long"
          onClick={() => switchTo(w, "/home")}
        >
          {t("work", { name: w.name })}
        </Pill>
      ))}
    </div>
  );
}
