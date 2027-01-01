"use client";

/**
 * From one's own training to the clinic where one works. Seen only by whoever has a seat
 * there; the way back is in the clinic's column.
 */
import { useTranslations } from "next-intl";
import { Pill } from "@/components/glass";
import { useFeature } from "@/lib/features";
import { FIRST } from "@/lib/surface";
import {
  type Workspace,
  isUsable,
  selectWorkspace,
  useWorkspaces,
} from "@/lib/workspace";

/** The clinics this account can work in; none while organisations are off. */
export function useSeats(): Workspace[] {
  const multi = useFeature("workspaces_multi");
  const workspaces = useWorkspaces().data;
  if (!multi || !Array.isArray(workspaces)) return [];
  return workspaces.filter((w) => w.kind !== "personal" && isUsable(w));
}

/** The first page of the room a workspace opens: a clinic's day, or one's own Today. */
export function firstPageOf(workspace: Workspace): string {
  return workspace.kind === "practice" ? FIRST.clinic : FIRST.glass;
}

/** Work in `workspace` from now on. A full load: no list may show the old one's rows. */
export function switchTo(workspace: Workspace): void {
  selectWorkspace(workspace.id);
  window.location.assign(firstPageOf(workspace));
}

/**
 * Work in `workspace` from now on, on the page already asked for (`deskFor`). A full
 * load here too: nothing read for the other room stays on the screen.
 */
export function enterHere(workspace: Workspace): void {
  selectWorkspace(workspace.id);
  window.location.reload();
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
          onClick={() => switchTo(w)}
        >
          {t("work", { name: w.name })}
        </Pill>
      ))}
    </div>
  );
}
