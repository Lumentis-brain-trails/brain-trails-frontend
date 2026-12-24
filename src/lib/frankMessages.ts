/**
 * Frank's messages (backend V5-0005): the person's preferences and web push.
 *
 * The backend plans every message from the person's acts and these preferences; the
 * browser only edits the preferences (`/me/notification-prefs`) and, for push, hands
 * over its subscription (`/me/push-subscriptions`). The service worker at `/sw.js`
 * shows what arrives and opens the click link. Push is optional on top of email: on
 * iPhone and iPad a web page can receive it only once it is added to the home screen.
 */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface FrankPrefs {
  /** ISO weekdays, 1 = Monday. */
  days: number[];
  /** Local time of day, `HH:MM[:SS]`. */
  at: string;
  timezone: string;
  email: boolean;
  push: boolean;
  quiet_start: string;
  quiet_end: string;
  /** Kinds of message turned off. */
  unsubscribed: string[];
}

export interface FrankPrefsOut extends FrankPrefs {
  /** Whether Frank writes in this environment at all (flag `engagement`). */
  enabled: boolean;
  /** Every kind of message, in priority order. */
  kinds: string[];
}

export interface PushConfig {
  enabled: boolean;
  public_key: string | null;
  subscriptions: number;
}

export const PREFS_QUERY_KEY = ["me", "notification-prefs"] as const;
export const PUSH_QUERY_KEY = ["me", "push"] as const;

export function useFrankPrefs(enabled = true) {
  return useQuery({
    queryKey: PREFS_QUERY_KEY,
    queryFn: () => api.get<FrankPrefsOut>("me/notification-prefs"),
    enabled,
  });
}

export function usePushConfig() {
  return useQuery({
    queryKey: PUSH_QUERY_KEY,
    queryFn: () => api.get<PushConfig>("me/push"),
  });
}

/** `HH:MM` of a `HH:MM[:SS]` time, for an `<input type="time">`. */
export function hhmm(time: string): string {
  return time.slice(0, 5);
}

/** Half an hour earlier or later, kept inside the day (07:00 to 21:00). */
export function shiftTime(at: string, minutes: number): string {
  const [hour, minute] = at.split(":").map(Number);
  const total = Math.min(
    21 * 60,
    Math.max(7 * 60, hour * 60 + minute + minutes)
  );
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(Math.floor(total / 60))}:${two(total % 60)}`;
}

/**
 * The name a kind of message has in `frank.kind`. The backend sends some with a `frank_`
 * in front, which the words do not have.
 */
export const kindKeys = (kind: string): string[] => [
  kind,
  kind.replace(/^frank_/, ""),
];

/** The browser's IANA time zone, or `fallback` where it cannot say. */
export function browserTimeZone(fallback: string): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || fallback;
  } catch {
    return fallback;
  }
}

/** The body of a save: the preferences without what only the server reports. */
export function prefsBody(prefs: FrankPrefs): FrankPrefs {
  return {
    days: [...prefs.days].sort((a, b) => a - b),
    at: hhmm(prefs.at),
    timezone: prefs.timezone,
    email: prefs.email,
    push: prefs.push,
    quiet_start: hhmm(prefs.quiet_start),
    quiet_end: hhmm(prefs.quiet_end),
    unsubscribed: [...prefs.unsubscribed].sort(),
  };
}

/** The VAPID key as the bytes `pushManager.subscribe` wants (base64url, no padding). */
export function urlBase64ToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** What this browser can do with push. */
export type PushSupport =
  | "supported"
  /** iPhone/iPad in Safari: push works only from the home-screen app. */
  | "add_to_home_screen"
  | "unsupported";

export function pushSupport(
  nav: Navigator | undefined = typeof navigator === "undefined"
    ? undefined
    : navigator,
  win: Window | undefined = typeof window === "undefined" ? undefined : window
): PushSupport {
  if (!nav || !win) return "unsupported";
  const ios =
    /iPad|iPhone|iPod/.test(nav.userAgent) ||
    (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
  const standalone =
    win.matchMedia?.("(display-mode: standalone)").matches === true ||
    (nav as Navigator & { standalone?: boolean }).standalone === true;
  if (ios && !standalone) return "add_to_home_screen";
  if ("serviceWorker" in nav && "PushManager" in win && "Notification" in win)
    return "supported";
  return "unsupported";
}

const SW_URL = "/sw.js";

/**
 * Ask for permission, subscribe this browser and hand the subscription to the backend.
 * Throws `DOMException` "NotAllowedError" when the person refuses.
 */
export async function subscribePush(publicKey: string): Promise<PushConfig> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    throw new DOMException("notifications refused", "NotAllowedError");
  const registration = await navigator.serviceWorker.register(SW_URL);
  await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));
  return api.post<PushConfig>("me/push-subscriptions", subscription.toJSON());
}

/** Forget this browser's subscription, here and on the backend. */
export async function unsubscribePush(): Promise<PushConfig | null> {
  const registration = await navigator.serviceWorker.getRegistration(SW_URL);
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return null;
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe();
  return api.post<PushConfig>("me/push-subscriptions/remove", { endpoint });
}

/** Whether this browser already holds a subscription. */
export async function hasPushSubscription(): Promise<boolean> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator))
    return false;
  const registration = await navigator.serviceWorker.getRegistration(SW_URL);
  return Boolean(await registration?.pushManager.getSubscription());
}
