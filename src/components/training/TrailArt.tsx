/**
 * The trail's drawings, as the APK 0.2 launcher drew them (`docs/apk-0.2/launcher.html`
 * in the exercises repository): the hills, the backpack that speaks, the tick, the
 * week's stamps and a stop's five stars. Flat shapes on paper, no outlines; colours are
 * the picture book's own, the same in both appearances (the trail is a paper page).
 */

/** The masthead: sky, sun, hills, a dotted path and three trees. */
export function Hills({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 375 180"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <rect width="375" height="180" fill="#CFE5E8" />
      <circle cx="302" cy="46" r="24" fill="#F7D774" />
      <ellipse cx="96" cy="50" rx="34" ry="11" fill="#FFFFFF" />
      <ellipse cx="120" cy="42" rx="22" ry="10" fill="#FFFFFF" />
      <path
        d="M-10 180V118c50-44 120-52 180-20 50-34 130-38 215 10v72z"
        fill="#A9C9A6"
      />
      <path
        d="M-10 180v-34c70-40 150-34 215-8 60-22 120-18 180 6v36z"
        fill="#8DB596"
      />
      <path
        d="M52 180c6-22 44-22 82-30s72-16 78-40 44-28 70-36"
        fill="none"
        stroke="#FFF9EC"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray="1 15"
      />
      <g fill="#7A5A3C">
        <rect x="34" y="120" width="5" height="18" rx="2" />
        <rect x="326" y="112" width="5" height="18" rx="2" />
        <rect x="250" y="134" width="5" height="16" rx="2" />
      </g>
      <g fill="#4F8A5F">
        <circle cx="36.5" cy="112" r="15" />
        <circle cx="328.5" cy="104" r="15" />
        <circle cx="252.5" cy="128" r="12" />
      </g>
    </svg>
  );
}

/** The backpack, drawn in a 60 x 60 box at (x, y) scaled to `size`. */
function Backpack({
  x = 0,
  y = 0,
  size = 60,
}: {
  x?: number;
  y?: number;
  size?: number;
}) {
  const k = size / 60;
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <ellipse
        cx="30"
        cy="56.5"
        rx="19"
        ry="2.6"
        fill="#B98F6E"
        opacity=".45"
      />
      <path
        d="M22 13v-3a8 8 0 0 1 16 0v3"
        fill="none"
        stroke="#7A5A3C"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <rect x="9" y="12" width="42" height="42" rx="15" fill="#F28B50" />
      <path
        d="M9 27a15 15 0 0 1 15-15h12a15 15 0 0 1 15 15v2H9z"
        fill="#DC6F38"
      />
      <rect x="27" y="24" width="6" height="9" rx="3" fill="#F7D774" />
      <rect x="16" y="38" width="28" height="14" rx="6" fill="#F7A572" />
      <circle cx="23" cy="43" r="2" fill="#4A3F3A" />
      <circle cx="37" cy="43" r="2" fill="#4A3F3A" />
      <path
        d="M27.5 46c1.5 1.7 3.5 1.7 5 0"
        fill="none"
        stroke="#4A3F3A"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="18.5" cy="47" r="2.4" fill="#F7D774" opacity=".8" />
      <circle cx="41.5" cy="47" r="2.4" fill="#F7D774" opacity=".8" />
    </g>
  );
}

/** The trail's companion, who says how today is going. */
export function Buddy({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 60 60" aria-hidden="true">
      <Backpack />
    </svg>
  );
}

/** A game of today's three, played. */
export function Tick({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 34 34" aria-hidden="true">
      <circle cx="17" cy="17" r="15" fill="#3F7A52" />
      <path
        d="M10 17.5l5 5L24.5 12"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A sun-shaped seal around a golden stamp. */
function burst(c: number, outer: number, inner: number, n: number): string {
  let d = "";
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const q = i % 2 ? inner : outer;
    d += `${i ? "L" : "M"}${(c + q * Math.cos(a)).toFixed(1)} ${(c + q * Math.sin(a)).toFixed(1)}`;
  }
  return `${d}z`;
}

const SEAL = burst(32, 31.5, 26.5, 14);

/** One day of the stamp card: an empty ring, a stamp, or a golden stamp. */
export function Stamp({
  kind,
  rotate = 0,
  strong = false,
}: {
  kind: "empty" | "ink" | "gold";
  rotate?: number;
  strong?: boolean;
}) {
  if (kind === "empty")
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle
          cx="32"
          cy="32"
          r="21"
          fill="none"
          stroke="#A88D6A"
          strokeWidth="2.6"
          strokeDasharray="3 5.2"
          strokeLinecap="round"
        />
      </svg>
    );
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      {kind === "gold" && (
        <path
          d={SEAL}
          fill="#F7D774"
          stroke="#D9B64A"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      )}
      <g transform={`rotate(${rotate} 32 32)`}>
        <circle
          cx="32"
          cy="32"
          r="21"
          fill="#FDE6D6"
          stroke="#F28B50"
          strokeWidth={strong ? 3.6 : 2.6}
        />
        <circle
          cx="32"
          cy="32"
          r="16.5"
          fill="none"
          stroke="#F28B50"
          strokeWidth="1.3"
          strokeDasharray="2 3"
        />
        <Backpack x={18.5} y={18} size={27} />
      </g>
    </svg>
  );
}

const STAR = (() => {
  let d = "";
  for (let k = 0; k < 10; k++) {
    const a = (Math.PI * k) / 5 - Math.PI / 2;
    const q = k % 2 ? 5.6 : 12.6;
    d += `${k ? "L" : "M"}${(15 + q * Math.cos(a)).toFixed(1)} ${(15.6 + q * Math.sin(a)).toFixed(1)}`;
  }
  return `${d}z`;
})();

/** Five stars, `n` of them full. */
export function Stars({ n }: { n: number }) {
  return (
    <svg viewBox="0 0 150 30" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          transform={`translate(${i * 30} 0)`}
          d={STAR}
          fill={i < n ? "#F2B92E" : "#FFFFFF"}
          stroke={i < n ? "#8A5E00" : "#8A7A66"}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
