import { afterEach, expect, test, vi } from "vitest";
import { flowImage } from "./flowImage";

const STYLE = {
  ink: [255, 255, 255] as const,
  alpha: 0.2,
  width: 1.2,
  glow: true,
};

/** A 2D context that records the strokes, since jsdom draws nothing. */
function fakeContext() {
  const strokes: { style: string; width: number; points: number }[] = [];
  let points = 0;
  const ctx = {
    globalCompositeOperation: "",
    lineCap: "",
    lineJoin: "",
    strokeStyle: "",
    lineWidth: 0,
    beginPath: () => {
      points = 0;
    },
    moveTo: () => {
      points += 1;
    },
    lineTo: () => {
      points += 1;
    },
    stroke: () => {
      strokes.push({
        style: ctx.strokeStyle,
        width: ctx.lineWidth,
        points,
      });
    },
  };
  return { ctx, strokes };
}

afterEach(() => vi.restoreAllMocks());

test("lines fade in from the seed and out before the end, added on a dark ground", () => {
  const { ctx, strokes } = fakeContext();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D
  );
  // one straight line across the map, 101 points
  const line = Array.from({ length: 101 }, (_, k) => [k / 100, 0.5]);
  const image = flowImage([line], [0, 1, 0, 1], STYLE, 200)!;
  expect([image.width, image.height]).toEqual([200, 200]);
  expect(ctx.globalCompositeOperation).toBe("lighter");
  const alphas = strokes.map((s) => Number(s.style.split(",")[3].slice(0, -1)));
  expect(alphas.length).toBeGreaterThan(10);
  // faint at both ends, full in the middle, never above the style's alpha
  expect(alphas[0]).toBeLessThan(0.3 * STYLE.alpha);
  expect(alphas[alphas.length - 1]).toBeLessThan(0.3 * STYLE.alpha);
  expect(Math.max(...alphas)).toBeCloseTo(STYLE.alpha, 3);
  expect(strokes.every((s) => s.width === STYLE.width)).toBe(true);
});

test("ink is laid over ink on a light ground; nothing to draw gives no image", () => {
  const { ctx } = fakeContext();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D
  );
  const line = [
    [0, 0],
    [0.5, 1],
  ];
  const image = flowImage([line], [0, 2, 0, 1], { ...STYLE, glow: false }, 100);
  expect(image!.height).toBe(50);
  expect(ctx.globalCompositeOperation).toBe("source-over");
  expect(flowImage([], [0, 1, 0, 1], STYLE)).toBeNull();
  expect(flowImage([line], [1, 1, 0, 1], STYLE)).toBeNull();
});

test("no canvas, no image", () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => {
    throw new Error("not implemented");
  });
  expect(
    flowImage(
      [
        [
          [0, 0],
          [1, 1],
        ],
      ],
      [0, 1, 0, 1],
      STYLE
    )
  ).toBeNull();
});
