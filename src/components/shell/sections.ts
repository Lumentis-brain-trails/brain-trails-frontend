/**
 * The sections of the working side, and which of them an edition shows: read by the rail
 * (`AppShell`) and by the clinic's column (`ClinicShell`), so the two cannot disagree.
 */
import { type Tier, isPremiumPath } from "@/lib/entitlements";
import type { Edition } from "@/lib/workspace";
import type { IconName } from "@/components/ui";

/** A section's name, as a key of `shell.nav` in the message catalogue. */
export type SectionKey =
  | "home"
  | "exercises"
  | "protocols"
  | "neurofeedback"
  | "media"
  | "recordings"
  | "landscape"
  | "patients"
  | "participants"
  | "people"
  | "school"
  | "learning"
  | "account"
  | "admin";

/** The words are not here: a module has no locale, so the rail resolves `key`. */
export type Section = { href: string; key: SectionKey; icon: IconName };

/** Where the work happens, in the order a session goes: pick, record, read. */
const MAIN: Section[] = [
  { href: "/home", key: "home", icon: "home" },
  { href: "/protocols", key: "protocols", icon: "protocol" },
  { href: "/media", key: "media", icon: "library" },
  { href: "/recordings", key: "recordings", icon: "recordings" },
  { href: "/landscape", key: "landscape", icon: "graph" },
];

/**
 * An organisation's sections (V4-0006): the people it records first, then the same work
 * and its staff; the Brain Landscape is a person's own map and stays in the personal workspace.
 * The people recorded are patients in a clinic and participants in a laboratory (T3):
 * one page, two words.
 */
function organisation(edition: Edition): Section[] {
  return [
    { href: "/home", key: "home", icon: "home" },
    {
      href: "/patients",
      key: edition === "therapy" ? "patients" : "participants",
      icon: "person",
    },
    { href: "/protocols", key: "protocols", icon: "protocol" },
    { href: "/recordings", key: "recordings", icon: "recordings" },
    { href: "/media", key: "media", icon: "library" },
    { href: "/people", key: "people", icon: "people" },
  ];
}

/**
 * Neurofeedback on your own landscape (V4-0010), under Protocols: a person's own map,
 * so the personal workspace only, and only with the flags it needs.
 */
const NEUROFEEDBACK: Section = {
  href: "/neurofeedback",
  key: "neurofeedback",
  icon: "target",
};

/** The exercises, to play freely (plan V5 C3), right after home. */
const EXERCISES: Section = {
  href: "/exercises",
  key: "exercises",
  icon: "flag",
};

/**
 * The sections an edition shows, in order (one place decides, V4-0006).
 *
 * `exercises` adds Exercises right after home once the Free and Pro screens are on
 * (plan V5 C3). `tier` is the person's own (`useOwnTier`; null while asked, when the
 * rail stays as it was): below Premium the personal rail loses every headband section
 * (decision of 2026-12-09), Protocols, My media, Recordings, the Brain Landscape and
 * Neurofeedback, so Free and Pro keep home and Exercises; Pro's program and history
 * live on home. An organisation's rail is about other people's data, which tiers
 * never gate.
 */
export function sectionsFor(
  edition: Edition,
  {
    neurofeedback = false,
    exercises = false,
    tier = null,
  }: { neurofeedback?: boolean; exercises?: boolean; tier?: Tier | null } = {}
): Section[] {
  if (edition !== "personal") return organisation(edition);
  let sections = MAIN;
  if (neurofeedback) {
    const at = sections.findIndex((s) => s.key === "protocols") + 1;
    sections = [...sections.slice(0, at), NEUROFEEDBACK, ...sections.slice(at)];
  }
  if (exercises) {
    const at = sections.findIndex((s) => s.key === "home") + 1;
    sections = [...sections.slice(0, at), EXERCISES, ...sections.slice(at)];
  }
  if (tier === null || tier === "premium") return sections;
  return sections.filter((s) => !isPremiumPath(s.href));
}

/**
 * A section owns its page and everything below it. A prefix match alone would
 * light Record up on /recordings too: the next character must be a boundary.
 */
export function isCurrentSection(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
