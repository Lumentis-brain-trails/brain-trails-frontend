import { describe, expect, test } from "vitest";
import { isCrossOriginWrite, safeSegments } from "./proxyGuard";

describe("safeSegments", () => {
  test("keeps plain segments, decoded", () => {
    expect(safeSegments(["recordings", "%61bc", "blocks"])).toEqual([
      "recordings",
      "abc",
      "blocks",
    ]);
  });
  test.each([
    [["recordings", ".."]],
    [["recordings", "%2e%2e", "admin"]],
    [["recordings", "a%2Fb"]],
    [["recordings", "a%5cb"]],
    [["recordings", "a\\b"]],
    [["recordings", "%E0%A4%A"]],
    [["recordings", "a b"]],
    [[]],
  ])("refuses %j", (path) => {
    expect(safeSegments(path)).toBeNull();
  });
});

describe("isCrossOriginWrite", () => {
  const req = (method: string, headers: Record<string, string>) =>
    new Request("https://app.example.com/api/backend/recordings", {
      method,
      headers,
    });
  test("reads are never refused", () => {
    expect(
      isCrossOriginWrite(req("GET", { origin: "https://evil.test" }))
    ).toBe(false);
  });
  test("a write from another site or subdomain is refused", () => {
    expect(
      isCrossOriginWrite(req("POST", { "sec-fetch-site": "same-site" }))
    ).toBe(true);
    expect(
      isCrossOriginWrite(req("DELETE", { origin: "https://x.example.com" }))
    ).toBe(true);
  });
  test("a write from this origin, or without browser headers, goes through", () => {
    expect(
      isCrossOriginWrite(req("POST", { "sec-fetch-site": "same-origin" }))
    ).toBe(false);
    expect(
      isCrossOriginWrite(req("POST", { origin: "https://app.example.com" }))
    ).toBe(false);
    expect(isCrossOriginWrite(req("POST", {}))).toBe(false);
  });
});
