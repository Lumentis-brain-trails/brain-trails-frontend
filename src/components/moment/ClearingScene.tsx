/**
 * The way to the clearing: a wood at dusk, a path, the person's point and a sunlit place
 * with a bench. Flat shapes, like the rest of the app; the only thing that moves is the
 * point, slowly, and it has somewhere to be wherever it is.
 */
import { useId } from "react";
import styles from "./moment.module.css";

/** The path, from the edge of the wood to the clearing: one cubic curve. */
const PATH = [
  [92, 258],
  [178, 284],
  [118, 136],
  [240, 118],
] as const;

function along(t: number): [number, number] {
  const u = 1 - t;
  const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [
    PATH.reduce((sum, p, k) => sum + w[k] * p[0], 0),
    PATH.reduce((sum, p, k) => sum + w[k] * p[1], 0),
  ];
}

const TREES: [number, number, number][] = [
  [34, 128, 1.05],
  [84, 98, 0.85],
  [128, 78, 0.75],
  [180, 60, 0.7],
  [20, 196, 1.2],
  [356, 100, 0.9],
  [322, 66, 0.75],
  [336, 188, 1.1],
  [226, 240, 1.05],
  [290, 262, 1.2],
  [362, 268, 1.1],
  [156, 296, 1.05],
];

function Tree({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-3" y="14" width="6" height="14" rx="2" fill="#5a3a22" />
      <path d="M0 -30 L15 -4 H-15 Z" fill="#2f7f75" />
      <path d="M0 -14 L19 18 H-19 Z" fill="#1d6a5f" />
    </g>
  );
}

export function ClearingScene({
  walk,
  you,
  there,
  label,
}: {
  /** 0 to 1 along the path. */
  walk: number;
  /** The word beside the point, and the one on the clearing. */
  you: string;
  there: string;
  label: string;
}) {
  const id = `clearing-${useId().replace(/\W/g, "")}`;
  const [x, y] = along(Math.min(1, Math.max(0, walk)));
  return (
    <svg
      viewBox="0 0 400 320"
      role="img"
      aria-label={label}
      className={styles.scene}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor="#ffe9a3" />
          <stop offset="0.6" stopColor="#d9e58b" />
          <stop offset="1" stopColor="#7fae3f" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="320" fill="#0d5b52" />
      <path d="M0 96 C90 50 250 34 400 70 V320 H0 Z" fill="#12695f" />
      <path d="M0 190 C120 130 290 160 400 130 V320 H0 Z" fill="#17776b" />
      <ellipse cx="248" cy="124" rx="104" ry="62" fill={`url(#${id})`} />
      <path
        d={`M${PATH[0].join(" ")} C${PATH[1].join(" ")} ${PATH[2].join(" ")} ${PATH[3].join(" ")}`}
        fill="none"
        stroke="#f0dfae"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray="0.1 14"
      />
      {TREES.map(([tx, ty, s]) => (
        <Tree key={`${tx}-${ty}`} x={tx} y={ty} s={s} />
      ))}
      {/* a bench, for two */}
      <g fill="#a8642e">
        <rect x="262" y="96" width="42" height="6" rx="2" />
        <rect x="262" y="106" width="42" height="6" rx="2" />
        <rect x="266" y="112" width="5" height="12" fill="#6b3f1f" />
        <rect x="295" y="112" width="5" height="12" fill="#6b3f1f" />
      </g>
      <text x="246" y="166" className={styles.there}>
        {there}
      </text>
      <g
        className={styles.point}
        style={{ transform: `translate(${x}px, ${y}px)` }}
        data-testid="point"
      >
        <circle r="19" fill="#ffffff" opacity="0.28" />
        <circle r="12" fill="#ffffff" stroke="#17302c" strokeWidth="3" />
        <text y="-25" className={styles.you}>
          {you}
        </text>
      </g>
    </svg>
  );
}
