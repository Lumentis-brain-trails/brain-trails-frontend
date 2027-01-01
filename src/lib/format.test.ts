import { expect, test } from "vitest";
import { formatDate, formatDateTime, formatDuration } from "./format";

test("formatDuration reads minutes and seconds, or a dash", () => {
  expect(formatDuration(null)).toBe("–");
  expect(formatDuration(38.4)).toBe("38 s");
  expect(formatDuration(252)).toBe("4 min 12 s");
});

test("formatDate includes the year", () => {
  expect(formatDate("2026-09-18T10:00:00Z")).toMatch(/2026/);
});

test("formatDateTime says the day and the time of day, in the reader's zone", () => {
  const iso = "2026-09-18T10:42:00Z";
  const local = new Date(iso);
  const hour = String(local.getHours()).padStart(2, "0");
  const minute = String(local.getMinutes()).padStart(2, "0");
  expect(formatDateTime(iso, "en-GB")).toBe(
    `${formatDate(iso, "en-GB")}, ${hour}:${minute}`
  );
  expect(formatDateTime(iso, "it")).toContain(`${hour}:${minute}`);
  expect(formatDateTime(iso, "it")).toMatch(/2026/);
});
