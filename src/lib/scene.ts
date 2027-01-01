/**
 * Which moment of the day the person's room is in (docs/DESIGN.md, "The landscape").
 *
 * The landscape follows the hour, three times a day; a light chosen in "Text and light"
 * holds one moment whatever the hour, and a device kept dark is in the night. Pure, and
 * not a client module, so the root layout can read `SCENE_BOOT_SCRIPT`: the hooks that
 * follow the clock and the choice are in `lib/look.ts`.
 *
 * Twin of the phone app's `components/glass/theme.tsx` and `lib/look.ts`.
 */
import { type Scene, sceneAt } from "@/components/glass/tokens";

/**
 * `system` follows the hour; the others hold one moment: `day` the morning, `sunset`,
 * and `evening` the night. The names are the phone app's.
 */
export const LIGHT_CHOICES = ["system", "day", "sunset", "evening"] as const;
export type LightChoice = (typeof LIGHT_CHOICES)[number];

/** localStorage key of the light chosen for the person's room; absent: by the hour. */
export const LIGHT_STORAGE_KEY = "bt-light";

/** The key `lib/theme.ts` keeps the app's appearance under (the same string). */
const THEME_KEY = "bt-theme";

/**
 * The choice as it is stored. Before there were four, "Day" and "Evening" were kept as
 * the app's appearance (`bt-theme`: `light`, `dark`): whoever chose one then still
 * holds it, the day or the night.
 */
export function lightChoiceOf(
  light: string | null,
  theme: string | null
): LightChoice {
  const kept = LIGHT_CHOICES.find((c) => c !== "system" && c === light);
  if (kept) return kept;
  return theme === "light" ? "day" : theme === "dark" ? "evening" : "system";
}

/** The moment to paint: the one held, else the night on a dark device, else the hour's. */
export function sceneOf(
  choice: LightChoice,
  systemDark: boolean,
  hour: number
): Scene {
  if (choice === "day") return "morning";
  if (choice === "sunset") return "sunset";
  if (choice === "evening" || systemDark) return "night";
  return sceneAt(hour);
}

/**
 * Runs in <head> before the body paints and writes `data-scene` on <html>, so a page
 * opened at night is never drawn in daylight first. The same rule as `lightChoiceOf`
 * and `sceneOf`, written out because it cannot wait for the bundle (`scene.test.ts`
 * runs it against them). Only the person's room reads the attribute.
 */
export const SCENE_BOOT_SCRIPT = `(function(){try{var l=localStorage.getItem("${LIGHT_STORAGE_KEY}"),t=localStorage.getItem("${THEME_KEY}"),c=l==="day"||l==="sunset"||l==="evening"?l:t==="light"?"day":t==="dark"?"evening":"system",h=new Date().getHours(),s=c==="day"?"morning":c==="sunset"?"sunset":c==="evening"||matchMedia("(prefers-color-scheme: dark)").matches?"night":h<5||h>=21?"night":h>=17?"sunset":"morning";document.documentElement.dataset.scene=s}catch(e){}})()`;
