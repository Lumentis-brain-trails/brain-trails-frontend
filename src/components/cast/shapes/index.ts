/** The five, in the order they introduce themselves. */
import { frank } from "./frank";
import type { Person } from "./kit";
import { laura } from "./laura";
import { maria } from "./maria";
import { paolo } from "./paolo";
import { rosa } from "./rosa";

export const WHO = ["frank", "maria", "paolo", "rosa", "laura"] as const;
export type Who = (typeof WHO)[number];

export const CAST: Record<Who, Person> = { frank, maria, paolo, rosa, laura };

/**
 * Their names: proper nouns, the same in every language, so they live here and not in
 * the message catalogue.
 */
export const NAME: Record<Who, string> = {
  frank: frank.name,
  maria: maria.name,
  paolo: paolo.name,
  rosa: rosa.name,
  laura: laura.name,
};
