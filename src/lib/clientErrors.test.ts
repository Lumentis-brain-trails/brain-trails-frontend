import { beforeEach, expect, test, vi } from "vitest";
import { reportError, resetReports, scrubbed } from "./clientErrors";

const post = vi.fn();
vi.mock("@/lib/api", () => ({
  api: { post: (...a: unknown[]) => post(...a) },
}));
const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";

beforeEach(() => {
  resetReports();
  post.mockReset().mockResolvedValue({});
});

test("nothing in a report names a person", () => {
  expect(scrubbed(`no ${ID} of ada@example.com`, 300)).toBe(
    "no [id] of [email]"
  );
  const error = new TypeError(`cannot read ${ID}`);
  error.stack = `at ada@example.com ${ID}`;
  reportError(error, "screen", "/account/sessions/[id]");
  expect(post).toHaveBeenCalledWith(
    "client-errors",
    {
      kind: "TypeError",
      where: "screen",
      page: "/account/sessions/[id]",
      message: "cannot read [id]",
      stack: "at [email] [id]",
    },
    { lostSignIn: "throw" }
  );
});

test("a page that breaks in a loop is told ten times, and a failed report is forgotten", () => {
  post.mockRejectedValue(new TypeError("network"));
  for (let i = 0; i < 30; i++) reportError(new Error("x"), "screen", "/today");
  expect(post).toHaveBeenCalledTimes(10);
});
