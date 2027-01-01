/**
 * The sections of the desk, the sober column of whoever works (`DeskShell`): a clinic's,
 * and the admin's. One place decides them, so the column and its tests cannot disagree.
 *
 * A clinic has its day, its patients and its own people. What a carer does for a patient
 * (the program, the messages, the map, the reports) is inside that patient's page, not a
 * section. Nothing of the first product is here (`lib/retired.ts`).
 */
import type { IconName } from "@/components/ui";
import type { FeatureName } from "@/lib/features";

/** A section's name, as a key of `shell.nav` in the message catalogue. */
export type SectionKey =
  | "clinicDay"
  | "patients"
  | "people"
  | "account"
  | "admin"
  | "adminApplications"
  | "adminOrganisations"
  | "adminPlans"
  | "adminPeople"
  | "adminExercises";

/** The words are not here: a module has no locale, so the column resolves `key`. */
export type Section = {
  href: string;
  key: SectionKey;
  icon: IconName;
  /** The backend's flag the page is behind: without it the column does not list it. */
  feature?: FeatureName;
};

/** A clinic at work, in the order of a carer's morning: who first, then everybody. */
export const CLINIC_SECTIONS: Section[] = [
  { href: "/clinic", key: "clinicDay", icon: "home" },
  { href: "/patients", key: "patients", icon: "person" },
  { href: "/people", key: "people", icon: "people" },
];

/** The admin's pages: who is here, who asks to come in, the clinics, the games. */
export const ADMIN_SECTIONS: Section[] = [
  { href: "/admin", key: "admin", icon: "shield" },
  {
    href: "/admin/people",
    key: "adminPeople",
    icon: "graph",
    feature: "people_overview",
  },
  { href: "/admin/applications", key: "adminApplications", icon: "people" },
  { href: "/admin/organisations", key: "adminOrganisations", icon: "home" },
  { href: "/admin/plans", key: "adminPlans", icon: "person" },
  { href: "/admin/exercises", key: "adminExercises", icon: "flag" },
];

/**
 * Whether `pathname` is the section at `href`. A section owns its page and everything
 * below it, except where another section starts lower down (`/admin` is not current on
 * `/admin/exercises`); the next character must be a boundary, so `/patients` is not
 * current on `/patientsx`.
 */
export function isCurrentSection(
  pathname: string,
  href: string,
  among: Section[] = []
): boolean {
  if (pathname === href) return true;
  if (!pathname.startsWith(`${href}/`)) return false;
  return !among.some(
    (other) =>
      other.href !== href &&
      other.href.startsWith(`${href}/`) &&
      (pathname === other.href || pathname.startsWith(`${other.href}/`))
  );
}
