import { describe, expect, test } from "vitest";
import {
  type EndedSession,
  isProgramSession,
  playedSlugs,
  storyMoments,
  storyPast,
} from "./story";

const session = (given: Partial<EndedSession>): EndedSession => ({
  id: "s",
  status: "done",
  started_at: "2026-12-20T09:00:00Z",
  ended_at: "2026-12-20T09:09:00Z",
  ...given,
});

describe("what the story reads in the person's sessions", () => {
  test("a finished program session is a moment: when it ended", () => {
    expect(storyMoments([session({})])).toEqual(["2026-12-20T09:09:00Z"]);
    // a list that gives no ending still says when it started
    expect(storyMoments([session({ ended_at: null })])).toEqual([
      "2026-12-20T09:00:00Z",
    ]);
  });

  test("a session left before its end turns no page", () => {
    expect(storyMoments([session({ status: "aborted" })])).toEqual([]);
    expect(storyMoments([session({ status: "running" })])).toEqual([]);
  });

  test("the monthly round is a day of training and no page, however a list says it", () => {
    expect(isProgramSession(session({ title: "Monthly check" }))).toBe(false);
    expect(isProgramSession(session({ slug: "_monthly-check" }))).toBe(false);
    expect(
      isProgramSession(session({ params: { check: { enrolment_id: "e" } } }))
    ).toBe(false);
    expect(
      storyMoments([session({ title: "Monthly check" }), session({ id: "t" })])
    ).toHaveLength(1);
  });

  test("a protocol a clinic assigned is not the program's session", () => {
    expect(
      isProgramSession(session({ slug: "attention-task", title: "Attention" }))
    ).toBe(false);
    expect(isProgramSession(session({ slug: "_program-session" }))).toBe(true);
  });

  test("a list that says nothing of what a session was is believed", () => {
    expect(isProgramSession(session({}))).toBe(true);
    expect(
      isProgramSession(session({ slug: null, title: "Program session" }))
    ).toBe(true);
    expect(isProgramSession(session({ params: { program: {} } }))).toBe(true);
  });

  test("the games played, in any session and on their own, once each", () => {
    const sessions = [
      session({
        block_scores: [
          { exercise: "cucina@0.2.0" },
          { exercise: "pranzo@1.0.0" },
        ],
      }),
      // a session left after a game still played it
      session({
        status: "aborted",
        block_scores: [{ exercise: "rotonda-amici@0.2.0" }],
      }),
      session({ block_scores: [{ exercise: null }, {}] }),
      session({ block_scores: null }),
    ];
    expect(
      playedSlugs(sessions, [{ slug: "cucina" }, { slug: "montaggio" }]).sort()
    ).toEqual(["cucina", "montaggio", "pranzo", "rotonda-amici"]);
  });

  test("only the moments and the games are kept of the answer", () => {
    const past = storyPast([
      session({ block_scores: [{ exercise: "cucina@0.2.0" }] }),
      session({
        title: "Monthly check",
        block_scores: [{ exercise: "pranzo@1.0.0" }],
      }),
    ]);
    expect(past).toEqual({
      finished: ["2026-12-20T09:09:00Z"],
      played: ["cucina", "pranzo"],
    });
  });
});
