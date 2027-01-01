/**
 * The pre-paint theme script and its key, without "use client", so server layouts
 * (the console's) can call `themeBootScript` while rendering.
 */
export type ThemeName = "light" | "dark";

/** localStorage key of an explicit choice; absent means "follow the system". */
export const THEME_STORAGE_KEY = "bt-theme";

/**
 * Runs in <head> before the body paints, so a dark page never flashes white.
 * Kept as a string because it must not wait for the bundle.
 *
 * `fallback` is the appearance before the person picks one: `system` (the product)
 * follows the system setting, live; a fixed one (the console: dark, as lumentis.ca)
 * is marked `data-theme-default` on <html> so the system setting doesn't override it.
 */
export function themeBootScript(fallback: ThemeName | "system"): string {
  const unset =
    fallback === "system"
      ? `t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"`
      : `t="${fallback}";d.dataset.themeDefault=t`;
  const failed = fallback === "system" ? "light" : fallback;
  return `(function(){var d=document.documentElement;try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="light"&&t!=="dark"){${unset}}d.dataset.theme=t}catch(e){d.dataset.theme="${failed}"}})()`;
}

/** The product's boot script: the stored choice, else the system setting. */
export const THEME_BOOT_SCRIPT = themeBootScript("system");
