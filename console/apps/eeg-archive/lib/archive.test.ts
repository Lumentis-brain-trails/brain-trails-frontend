import { describe, expect, test } from "vitest";
import type { ArchiveRecording, ArchiveTrail } from "@console/lib/client";
import {
  GREY,
  PALETTE,
  blockBox,
  clampSpan,
  clock,
  colourOf,
  derivatives,
  keyParam,
  listPath,
  noFilters,
  percent,
  range,
  scale,
  stepSpan,
  tracePath,
  trailLabels,
  trailPoints,
} from "./archive";

const ROW: ArchiveRecording = {
  key: "0123456789abcdef",
  person_key: "fedcba9876543210",
  month: "2026-12",
  status: "done",
  duration_s: 160,
  device: "Muse 2",
  age_band: "25-34",
  sex: "female",
  protocol: "Evidence",
  protocol_shared: true,
  has_protocol: true,
  blocks: ["Eyes closed", "Task"],
  quality: "good",
  derivatives: { raw: true, clean: true, reve: false, features: true },
};

const TRAIL: ArchiveTrail = {
  embedder: "reve:1",
  dim: 512,
  n_windows: 4,
  thinned: false,
  explained: [0.6, 0.2],
  blocks: [
    { kind: "baseline", label: "Eyes closed", t_start_s: 0, t_end_s: 2 },
    { kind: "gonogo", label: null, t_start_s: 2, t_end_s: 4 },
  ],
  t: [0, 1, 2, 3],
  x: [0, 1, 2, 3],
  y: [0, 1, 0, 1],
  block: [0, 0, 1, null],
  trial: [null, null, "go", null],
};

describe("the archive's helpers", () => {
  test("keys are 16 lowercase hex, nothing else", () => {
    expect(keyParam("0123456789abcdef")).toBe("0123456789abcdef");
    expect(keyParam("0123456789ABCDEF")).toBeNull();
    expect(keyParam("0b6c1f0e-8a52-4bb2-9d0b-3c4c8f9f1a11")).toBeNull();
    expect(keyParam(null)).toBeNull();
  });

  test("the list's path carries the filters and the cursor", () => {
    expect(listPath(noFilters())).toBe("archive/recordings?limit=50");
    expect(
      listPath(
        { protocol: "p1", device: "Muse 2", quality: "good", reve: "no" },
        "c/1"
      )
    ).toBe(
      "archive/recordings?protocol=p1&device=Muse+2&quality=good&has_reve=false&limit=50&cursor=c%2F1"
    );
    expect(listPath({ ...noFilters(), reve: "yes" })).toContain(
      "has_reve=true"
    );
  });

  test("derivatives in table order", () => {
    expect(derivatives(ROW)).toEqual(["raw", "clean", "features"]);
  });

  test("a span stays inside the recording", () => {
    expect(clampSpan(-5, 30, 160)).toBe(0);
    expect(clampSpan(150, 30, 160)).toBe(130);
    expect(clampSpan(50, 600, 160)).toBe(0);
    expect(clampSpan(900, 30, null)).toBe(900);
    expect(stepSpan(0, 30, 160, 1)).toBe(30);
    expect(stepSpan(120, 30, 160, 1)).toBe(130);
    expect(stepSpan(10, 30, 160, -1)).toBe(0);
  });

  test("a trace scales to its lane and breaks at missing samples", () => {
    expect(range([null, 3, 1, NaN, 2])).toEqual([1, 3]);
    expect(range([])).toEqual([-1, 1]);
    expect(range([5, 5])).toEqual([4, 6]);
    expect(scale(0, 0, 0, 10)(3)).toBe(5);
    const d = tracePath([0, 1, 2, 3], [0, 10, null, 10], 0, 3, 300, 0, 100);
    expect(d).toBe("M0.0 100.0L100.0 0.0M300.0 0.0");
    expect(tracePath([], [], 0, 1, 10, 0, 10)).toBe("");
  });

  test("a block box is clipped to the drawn span", () => {
    const block = { kind: null, label: "B", t_start_s: 5, t_end_s: 15 };
    expect(blockBox(block, 10, 20, 100)).toEqual({ x: 0, w: 50 });
    expect(blockBox(block, 20, 30, 100)).toBeNull();
  });

  test("the trail colours windows by block or by trial", () => {
    expect(trailLabels(TRAIL, "block")).toEqual({
      labels: ["Eyes closed", "gonogo"],
      index: [0, 0, 1, -1],
    });
    expect(trailLabels(TRAIL, "trial")).toEqual({
      labels: ["go"],
      index: [-1, -1, 0, -1],
    });
    const { points } = trailPoints(TRAIL, "block", 100, 10);
    expect(points.map((p) => p.colour)).toEqual([
      PALETTE[0],
      PALETTE[0],
      PALETTE[1],
      GREY,
    ]);
    expect(points[0]).toMatchObject({ x: 10, y: 90, labelled: true });
    expect(points[3]).toMatchObject({ x: 90, y: 10, labelled: false });
    expect(colourOf(12)).toBe(PALETTE[0]);
  });

  test("numbers as the pages show them", () => {
    expect(percent(0.856)).toBe("86%");
    expect(percent(null)).toBe("–");
    expect(clock(75)).toBe("1:15");
    expect(clock(3725)).toBe("1:02:05");
    expect(clock(null)).toBe("–");
  });
});
