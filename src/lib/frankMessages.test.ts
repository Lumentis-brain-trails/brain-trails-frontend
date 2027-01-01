import { describe, expect, test } from "vitest";
import {
  browserTimeZone,
  hhmm,
  kindKeys,
  prefsBody,
  pushSupport,
  shiftTime,
  urlBase64ToUint8Array,
} from "./frankMessages";

describe("urlBase64ToUint8Array", () => {
  test("decodes base64url without padding", () => {
    // "hello?" in base64url is "aGVsbG8_" (no padding needed).
    const bytes = urlBase64ToUint8Array("aGVsbG8_");
    expect(Array.from(bytes)).toEqual([104, 101, 108, 108, 111, 63]);
  });

  test("adds the padding atob needs", () => {
    expect(Array.from(urlBase64ToUint8Array("YQ"))).toEqual([97]);
  });
});

test("hhmm keeps hours and minutes", () => {
  expect(hhmm("10:00:00")).toBe("10:00");
  expect(hhmm("21:30")).toBe("21:30");
});

test("the browser's zone is used, with a fallback", () => {
  expect(browserTimeZone("Europe/Rome")).toBeTruthy();
});

test("a save sends the preferences only, sorted and in HH:MM", () => {
  const body = prefsBody({
    days: [5, 1, 3],
    at: "10:00:00",
    timezone: "Europe/Rome",
    email: true,
    push: false,
    quiet_start: "21:00:00",
    quiet_end: "08:00:00",
    unsubscribed: ["weekly_recap", "lapse"],
    // what only the server reports is dropped
    ...({ enabled: true, kinds: ["reminder"] } as object),
  });
  expect(body).toEqual({
    days: [1, 3, 5],
    at: "10:00",
    timezone: "Europe/Rome",
    email: true,
    push: false,
    quiet_start: "21:00",
    quiet_end: "08:00",
    unsubscribed: ["lapse", "weekly_recap"],
  });
});

describe("pushSupport", () => {
  const win = (standalone: boolean, push = true) =>
    ({
      matchMedia: () => ({ matches: standalone }),
      ...(push ? { PushManager: {}, Notification: {} } : {}),
    }) as unknown as Window;
  const nav = (userAgent: string, extra: object = {}) =>
    ({
      userAgent,
      platform: "",
      maxTouchPoints: 0,
      serviceWorker: {},
      ...extra,
    }) as unknown as Navigator;

  test("an iPhone in Safari needs the home-screen app", () => {
    expect(
      pushSupport(nav("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)"), win(false))
    ).toBe("add_to_home_screen");
  });

  test("an iPad that reports itself as a Mac is still an iPad", () => {
    expect(
      pushSupport(
        nav("Macintosh", { platform: "MacIntel", maxTouchPoints: 5 }),
        win(false)
      )
    ).toBe("add_to_home_screen");
  });

  test("the home-screen app on iPhone can subscribe", () => {
    expect(pushSupport(nav("iPhone"), win(true))).toBe("supported");
  });

  test("a desktop browser with push can subscribe", () => {
    expect(
      pushSupport(nav("Mozilla/5.0 (X11; Linux) Chrome"), win(false))
    ).toBe("supported");
  });

  test("a browser without push cannot", () => {
    expect(pushSupport(nav("Old"), win(false, false))).toBe("unsupported");
    expect(pushSupport(undefined, undefined)).toBe("unsupported");
  });
});

test("the time moves by half an hour, inside the day", () => {
  expect(shiftTime("09:00", 30)).toBe("09:30");
  expect(shiftTime("09:00:00", -30)).toBe("08:30");
  expect(shiftTime("07:10", -30)).toBe("07:00");
  expect(shiftTime("21:00", 30)).toBe("21:00");
});

test("a kind of message is named with or without the backend's prefix", () => {
  expect(kindKeys("frank_reminder")).toEqual(["frank_reminder", "reminder"]);
  expect(kindKeys("reminder")).toContain("reminder");
});
