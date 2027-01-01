/**
 * The questionnaire's own small drawings (plan V6, L29): the API no longer sends an
 * emoji for a built-in answer, so each one is drawn here by its key. Flat, two tones,
 * like the coins. Always decoration: the words beside them say it.
 *
 * A key without a drawing (a newer backend) gets none, and its words stand alone.
 */

const INK = "#17302C";

/** A face: its colour, its eyes, its mouth, and its brows when they say something. */
interface FaceSpec {
  tone: string;
  shade: string;
  mouth: string;
  eyes?: "open" | "shut" | "low" | "wide";
  brows?: string;
  mouthFill?: boolean;
}

const YELLOW = { tone: "#FBD36B", shade: "#EDB63C" };
const PEACH = { tone: "#F6B79A", shade: "#E2946F" };
const BLUE = { tone: "#A9CDE4", shade: "#7FAECB" };
const GREEN = { tone: "#A8D9C4", shade: "#7DBFA5" };
const CORAL = { tone: "#F39A8B", shade: "#DD7565" };

const FACES: Record<string, FaceSpec> = {
  calm: { ...GREEN, eyes: "shut", mouth: "M9 15 Q12 16.6 15 15" },
  content: { ...YELLOW, mouth: "M8.5 14.6 Q12 17.6 15.5 14.6" },
  happy: {
    ...YELLOW,
    mouth: "M8 14 H16 Q15.4 18.6 12 18.6 Q8.6 18.6 8 14 Z",
    mouthFill: true,
  },
  energized: {
    ...YELLOW,
    eyes: "wide",
    mouth: "M8.4 14 H15.6 Q15 18 12 18 Q9 18 8.4 14 Z",
    mouthFill: true,
    brows: "M7 6.6 L10 5.8 M17 6.6 L14 5.8",
  },
  motivated: {
    ...YELLOW,
    mouth: "M8.6 15 Q12.6 17.6 15.6 14",
    brows: "M7.2 7 L10.2 7.8 M16.8 7 L13.8 7.8",
  },
  unmotivated: { ...BLUE, eyes: "low", mouth: "M9 16 H15" },
  bored: { ...BLUE, eyes: "low", mouth: "M9 16.4 L15 15.4" },
  tired: {
    ...BLUE,
    eyes: "shut",
    mouth: "M10.4 15 Q12 13.8 13.6 15 Q14 17.8 12 17.8 Q10 17.8 10.4 15 Z",
    mouthFill: true,
  },
  down: { ...BLUE, mouth: "M9 16.8 Q12 14.8 15 16.8" },
  sad: {
    ...BLUE,
    mouth: "M8.6 17.2 Q12 13.8 15.4 17.2",
    brows: "M7 7.8 L10 6.4 M17 7.8 L14 6.4",
  },
  anxious: {
    ...PEACH,
    eyes: "wide",
    mouth: "M8.4 16.4 L10.2 15.2 L12 16.4 L13.8 15.2 L15.6 16.4",
  },
  stressed: {
    ...CORAL,
    mouth: "M8.6 15 H15.4 V17.4 H8.6 Z M12 15 V17.4",
    brows: "M7 6.6 L10 7.8 M17 6.6 L14 7.8",
  },
  annoyed: {
    ...CORAL,
    eyes: "low",
    mouth: "M9 16.6 Q12 15.2 15 16.2",
    brows: "M7 6.8 L10.2 8 M17 6.8 L13.8 8",
  },
};

/** The five points of a scale, first to last, as faces from low to high. */
const POINTS = ["sad", "down", "unmotivated", "content", "happy"] as const;
/** For what is heavy when it is high, the same faces the other way round. */
const HEAVY = new Set(["fatigue", "stress"]);

function Face({ spec }: { spec: FaceSpec }) {
  const { tone, shade, mouth, eyes = "open", brows, mouthFill } = spec;
  return (
    <>
      <circle cx="12" cy="12" r="11" fill={tone} />
      <path
        d="M12 23 A11 11 0 0 0 21.8 7 Q21 17.6 8.4 22.4 A11 11 0 0 0 12 23 Z"
        fill={shade}
      />
      <g
        fill="none"
        stroke={INK}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {eyes === "shut" ? (
          <path d="M7 10.6 Q8.6 12 10.2 10.6 M13.8 10.6 Q15.4 12 17 10.6" />
        ) : (
          <>
            {eyes === "low" && <path d="M6.8 9.2 H10.2 M13.8 9.2 H17.2" />}
            <circle
              cx="8.6"
              cy="10.6"
              r={eyes === "wide" ? 1.2 : 0.7}
              fill={INK}
            />
            <circle
              cx="15.4"
              cy="10.6"
              r={eyes === "wide" ? 1.2 : 0.7}
              fill={INK}
            />
          </>
        )}
        {brows && <path d={brows} />}
        <path d={mouth} fill={mouthFill ? INK : "none"} />
      </g>
    </>
  );
}

const THINGS: Record<string, React.ReactNode> = {
  caffeine: (
    <>
      <path d="M4 8 H17 V14 Q17 19 12 19 H9 Q4 19 4 14 Z" fill="#12695F" />
      <path d="M12 8 H17 V14 Q17 19 12 19 H11 Q15 17 12 8 Z" fill="#0B4B44" />
      <path
        d="M17 10 H19 Q21 10 21 12.4 Q21 15 17 15"
        fill="none"
        stroke="#12695F"
        strokeWidth="1.8"
      />
      <path
        d="M8 5.6 Q9.6 4.4 8 2.8 M12.4 5.6 Q14 4.4 12.4 2.8"
        fill="none"
        stroke="#C98A3C"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </>
  ),
  nicotine: (
    <>
      <rect x="2" y="13" width="14" height="4.4" rx="1.4" fill="#F1E5CC" />
      <rect x="2" y="13" width="5" height="4.4" rx="1.4" fill="#E0A050" />
      <rect x="16" y="13" width="3" height="4.4" rx="1" fill="#E0604F" />
      <path
        d="M18 10 Q20.6 8.4 18.6 6 Q17.4 4.4 19 3"
        fill="none"
        stroke="#7FAECB"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </>
  ),
  meal: (
    <>
      <path d="M3 11 H21 Q21 19.6 12 19.6 Q3 19.6 3 11 Z" fill="#E0604F" />
      <path d="M12 11 H21 Q21 19.6 12 19.6 Q17 17 12 11 Z" fill="#B8453A" />
      <path
        d="M8.4 8 Q10 6.6 8.4 5 M13 8 Q14.6 6.6 13 5"
        fill="none"
        stroke="#C98A3C"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </>
  ),
  exercise: (
    <>
      <path
        d="M3 7 L8 6.4 Q9.4 10.6 14 11.4 Q21 12.4 21 16 V17.4 H3 Z"
        fill="#3A8FC0"
      />
      <path d="M3 17.4 H21 V19 Q21 20 20 20 H4 Q3 20 3 19 Z" fill="#F9CB46" />
      <path
        d="M10 9.8 L8.6 11.4 M12.4 11 L11 12.8"
        stroke="#FFFFFF"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </>
  ),
  meditation: (
    <>
      <circle cx="12" cy="6" r="3" fill="#E0A050" />
      <path d="M8 18 Q8 10 12 10 Q16 10 16 18 Z" fill="#7C5BB0" />
      <path d="M12 10 Q16 10 16 18 H12.6 Q14 14 12 10 Z" fill="#5C3F8C" />
      <path
        d="M3.6 17 Q8 21.4 12 18.6 Q16 21.4 20.4 17 Q12 14.6 3.6 17 Z"
        fill="#7C5BB0"
      />
    </>
  ),
  nap: (
    <>
      <path d="M3 12 Q12 8.4 21 12 V18 Q12 20.4 3 18 Z" fill="#A9CDE4" />
      <path
        d="M13 10.4 Q17 10.6 21 12 V18 Q17 19 13 19.1 Q17 15 13 10.4 Z"
        fill="#7FAECB"
      />
      <path
        d="M14 3 H18 L14 7 H18"
        fill="none"
        stroke={INK}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  alcohol: (
    <>
      <path d="M7 3 H17 Q17.6 12 12 12 Q6.4 12 7 3 Z" fill="#F6B79A" />
      <path d="M6.9 6 H17.1 Q16.8 12 12 12 Q7.2 12 6.9 6 Z" fill="#B8453A" />
      <path
        d="M12 12 V19.6 M8 20 H16"
        stroke={INK}
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </>
  ),
  cannabis: (
    <>
      <path
        d="M12 2.6 Q14 8 12 14 Q10 8 12 2.6 Z M4.4 7 Q9.6 8.6 12 14 Q6 12.6 4.4 7 Z M19.6 7 Q14.4 8.6 12 14 Q18 12.6 19.6 7 Z M4 15.4 Q8 13 12 14.6 Q8 18 4 15.4 Z M20 15.4 Q16 13 12 14.6 Q16 18 20 15.4 Z"
        fill="#4C9B6B"
      />
      <path d="M12 14 V21" stroke="#2F7049" strokeWidth="1.6" />
    </>
  ),
  water: (
    <>
      <path
        d="M6 3 H18 L16.6 20 Q16.5 21 15.5 21 H8.5 Q7.5 21 7.4 20 Z"
        fill="#DCEAF3"
      />
      <path
        d="M6.5 9 H17.5 L16.6 20 Q16.5 21 15.5 21 H8.5 Q7.5 21 7.4 20 Z"
        fill="#3A8FC0"
      />
      <path d="M12 9 H17.5 L16.6 20 Q16.5 21 15.5 21 H12 Z" fill="#2A6F99" />
    </>
  ),
  screen: (
    <>
      <rect x="4" y="4" width="16" height="11.4" rx="1.6" fill="#4C625D" />
      <rect x="5.8" y="5.8" width="12.4" height="7.8" rx="0.6" fill="#A9CDE4" />
      <path d="M12 5.8 H18.2 V13.6 H14.6 Q15.6 9.4 12 5.8 Z" fill="#7FAECB" />
      <path
        d="M2 16.6 H22 L20.6 19.4 Q20.4 20 19.6 20 H4.4 Q3.6 20 3.4 19.4 Z"
        fill="#7FAECB"
      />
    </>
  ),
  caffeine_6h: (
    <>
      <path
        d="M2.6 10 H13.6 V15 Q13.6 19.6 9.4 19.6 H6.8 Q2.6 19.6 2.6 15 Z"
        fill="#12695F"
      />
      <path
        d="M9 10 H13.6 V15 Q13.6 19.6 9.4 19.6 H8.4 Q11.6 17.6 9 10 Z"
        fill="#0B4B44"
      />
      <path
        d="M13.6 12.6 H15 Q16.8 12.6 16.8 14.4 Q16.8 16.4 13.6 16.4"
        fill="none"
        stroke="#12695F"
        strokeWidth="1.6"
      />
      <circle
        cx="17.4"
        cy="6.6"
        r="4.4"
        fill="#FFF8EA"
        stroke="#C98A3C"
        strokeWidth="1.5"
      />
      <path
        d="M17.4 4.2 V6.6 L19.2 7.8"
        fill="none"
        stroke={INK}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  jetlag: (
    <>
      <path d="M21.6 3 L3 10.4 L9.6 13 L12.4 20 Z" fill="#7FAECB" />
      <path d="M21.6 3 L9.6 13 L12.4 20 Z" fill="#3A8FC0" />
      <path
        d="M5.4 14.8 A3.7 3.7 0 1 0 9.4 20.2 A3.1 3.1 0 0 1 5.4 14.8 Z"
        fill="#F9CB46"
      />
    </>
  ),
  headache: (
    <>
      <Face
        spec={{
          ...CORAL,
          eyes: "shut",
          mouth: "M9 16.8 Q12 15.2 15 16.8",
          brows: "M7 7.8 L10 8.8 M17 7.8 L14 8.8",
        }}
      />
      <path
        d="M12.8 1.6 L10.8 4 H13.4 L11.4 6.6"
        fill="none"
        stroke="#F9CB46"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  eye_strain: (
    <>
      <path d="M2 12 Q12 3.6 22 12 Q12 20.4 2 12 Z" fill="#F1E5CC" />
      <path d="M2 12 Q12 20.4 22 12 Q12 17.4 2 12 Z" fill="#E2946F" />
      <circle cx="12" cy="11.6" r="4.2" fill="#3A8FC0" />
      <circle cx="12" cy="11.6" r="1.8" fill={INK} />
      <path
        d="M4.2 11.8 L6.8 11 M19.8 11.8 L17.2 12.4"
        stroke="#E0604F"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </>
  ),
  jaw_tension: (
    <>
      <Face
        spec={{
          ...PEACH,
          mouth: "M8 14.6 H16 V17.4 H8 Z M10.7 14.6 V17.4 M13.3 14.6 V17.4",
          brows: "M7 7.2 L10 8 M17 7.2 L14 8",
        }}
      />
      <path
        d="M3.6 14.4 L5.6 15.4 M3.8 17.6 L5.6 16.8 M20.4 14.4 L18.4 15.4"
        stroke="#B8453A"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </>
  ),
  congestion: (
    <>
      <Face
        spec={{ ...BLUE, eyes: "low", mouth: "M9.4 17.8 Q12 16.6 14.6 17.8" }}
      />
      <circle cx="12" cy="13.6" r="2" fill="#E0604F" />
    </>
  ),
  hungry: (
    <>
      <circle cx="12" cy="12" r="6.4" fill="#F1E5CC" />
      <circle cx="12" cy="12" r="3.8" fill="#FFF8EA" />
      <path
        d="M2.2 3.6 V8 Q2.2 9.8 3.6 9.8 Q5 9.8 5 8 V3.6 M3.6 3.6 V20.4 M20.4 20.4 V3.6 Q22.6 8 20.4 12"
        fill="none"
        stroke="#4C625D"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  dehydrated: (
    <>
      <path
        d="M12 2.6 Q19 11 19 15 A7 7 0 0 1 5 15 Q5 11 12 2.6 Z"
        fill="#DCEAF3"
      />
      <path d="M5.3 17 H18.7 A7 7 0 0 1 5.3 17 Z" fill="#3A8FC0" />
    </>
  ),
  none: (
    <path
      d="M5.6 5.6 L18.4 18.4 M12 2.6 A9.4 9.4 0 1 0 12.01 2.6"
      fill="none"
      stroke="#4C625D"
      strokeWidth="2"
      strokeLinecap="round"
    />
  ),
};

function Pill({ mark }: { mark: React.ReactNode }) {
  return (
    <>
      <g transform="rotate(-38 10 12)">
        <rect x="1.6" y="8" width="16.8" height="8" rx="4" fill="#F1E5CC" />
        <path d="M10 8 H14.4 A4 4 0 0 1 14.4 16 H10 Z" fill="#E0604F" />
      </g>
      <g
        fill="none"
        stroke={INK}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {mark}
      </g>
    </>
  );
}
THINGS.usual = <Pill mark={<path d="M15.4 18.4 L17.6 20.6 L21.6 16" />} />;
THINGS.changed = (
  <Pill mark={<path d="M15 17 H21.4 L19.6 15.2 M21.4 20.4 H15 L16.8 22.2" />} />
);
THINGS.missed = <Pill mark={<path d="M16 16 L21 21 M21 16 L16 21" />} />;

const DISC: Record<string, React.ReactNode> = {
  focus: (
    <>
      <circle cx="12" cy="12" r="10" fill="#E0604F" />
      <circle cx="12" cy="12" r="6.6" fill="#FFF8EA" />
      <circle cx="12" cy="12" r="3.2" fill="#B8453A" />
    </>
  ),
  sleep: (
    <>
      <path
        d="M15.6 2.8 A10 10 0 1 0 21.4 15 A8 8 0 0 1 15.6 2.8 Z"
        fill="#F9CB46"
      />
      <path
        d="M21.4 15 A10 10 0 0 1 5 19.4 Q13.4 21 17 14.6 Z"
        fill="#D9A62B"
      />
    </>
  ),
  fatigue: (
    <>
      <rect x="2" y="7" width="17" height="10" rx="2.6" fill="#7FAECB" />
      <rect x="19.6" y="10" width="2.4" height="4" rx="1" fill="#7FAECB" />
      <rect x="4.2" y="9.2" width="5" height="5.6" rx="1.2" fill="#FFF8EA" />
    </>
  ),
  stress: (
    <path
      d="M2 13 L6 13 L8.4 6 L12 19 L15.4 9 L17.4 13 H22"
      fill="none"
      stroke="#B8453A"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  hours_awake: (
    <>
      <circle cx="12" cy="12" r="5.4" fill="#F9CB46" />
      <path
        d="M12 1.8 V4 M12 20 V22.2 M1.8 12 H4 M20 12 H22.2 M4.8 4.8 L6.4 6.4 M17.6 17.6 L19.2 19.2 M19.2 4.8 L17.6 6.4 M6.4 17.6 L4.8 19.2"
        stroke="#D9A62B"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </>
  ),
};

/** What draws an item's name; the ones about the last hours borrow their first answer's. */
const ITEMS: Record<string, React.ReactNode> = {
  ...DISC,
  sleep_hours: DISC.sleep,
  emotions: <Face spec={FACES.content} />,
  last_2h: THINGS.caffeine,
  last_24h: THINGS.alcohol,
  physical: THINGS.headache,
  medication: THINGS.usual,
};

function Svg({ size, children }: { size: number; children: React.ReactNode }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="flex-none"
    >
      {children}
    </svg>
  );
}

/** What stands for a built-in item or option; null when there is no drawing for it. */
export function drawingOf(item: string, option?: string): React.ReactNode {
  if (option === undefined) return ITEMS[item] ?? null;
  if (/^[1-5]$/.test(option) && item in DISC) {
    const i = Number(option) - 1;
    return <Face spec={FACES[POINTS[HEAVY.has(item) ? 4 - i : i]]} />;
  }
  if (item === "emotions" && FACES[option])
    return <Face spec={FACES[option]} />;
  return Object.hasOwn(THINGS, option) ? THINGS[option] : null;
}

export function ContextDrawing({
  item,
  option,
  size = 24,
}: {
  item: string;
  option?: string;
  size?: number;
}) {
  const drawing = drawingOf(item, option);
  return drawing ? <Svg size={size}>{drawing}</Svg> : null;
}
