/**
 * What this browser remembers for the person, under the phone app's own door: the
 * modules copied from the app (`npm run twins`) keep small things on the device
 * through `storage` (a "Not today", a notice read), and here the device is this
 * browser's `localStorage`, under the site's `bt-` names.
 *
 * A browser that keeps nothing (storage blocked) answers null and forgets: what is
 * asked once a day is then asked again, and nothing breaks.
 */
const key = (name: string) => `bt-${name}`;

export const storage = {
  get(name: string): string | null {
    try {
      return window.localStorage.getItem(key(name));
    } catch {
      return null;
    }
  },
  set(name: string, value: string): void {
    try {
      window.localStorage.setItem(key(name), value);
    } catch {
      // see above
    }
  },
  remove(name: string): void {
    try {
      window.localStorage.removeItem(key(name));
    } catch {
      // see above
    }
  },
};
