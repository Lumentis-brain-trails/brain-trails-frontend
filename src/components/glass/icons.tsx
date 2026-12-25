/** The glass look's icons: one 24-unit grid, one rounded stroke, never an emoji. */
const PATHS = {
  bell: "M6 17 V11 A6 6 0 0 1 18 11 V17 L20 19 H4 Z M10 21.5 H14",
  today: "M4 11 L12 4 L20 11 V20 H14 V14 H10 V20 H4 Z",
  path: "M5 20 C5 14 19 15 19 9 C19 6 16 4 12 4 M3.4 20 A1.6 1.6 0 1 0 6.6 20 A1.6 1.6 0 1 0 3.4 20",
  games:
    "M4 7.5 A3.5 3.5 0 1 0 11 7.5 A3.5 3.5 0 1 0 4 7.5 M13 7.5 A3.5 3.5 0 1 0 20 7.5 A3.5 3.5 0 1 0 13 7.5 M4 16.5 A3.5 3.5 0 1 0 11 16.5 A3.5 3.5 0 1 0 4 16.5 M13 16.5 A3.5 3.5 0 1 0 20 16.5 A3.5 3.5 0 1 0 13 16.5",
  progress: "M5 19 V13 M12 19 V8 M19 19 V4",
  me: "M8 8 A4 4 0 1 0 16 8 A4 4 0 1 0 8 8 M4 21 C5 15 19 15 20 21",
  landscape: "M2 20 L9 8 L13.5 15 L16 11 L22 20 Z",
  messages: "M4 5 H20 V16 H10 L6 20 V16 H4 Z",
  tick: "M5 12 L10 17 L19 7",
  back: "M15 5 L8 12 L15 19",
  next: "M9 5 L16 12 L9 19",
  plus: "M12 5 V19 M5 12 H19",
  minus: "M5 12 H19",
  // where somebody is: a ring with its four marks and its middle
  here: "M12 2.5 V6 M12 18 V21.5 M2.5 12 H6 M18 12 H21.5 M6 12 A6 6 0 1 0 18 12 A6 6 0 1 0 6 12 M11.9 12 H12.1",
  pencil: "M4 20 L5 15.5 L16 4.5 L19.5 8 L8.5 19 Z M13.5 7 L17 10.5",
  pause: "M9 6 V18 M15 6 V18",
  alert: "M12 4.5 V13.5 M12 19 V19.1",
  close: "M6 6 L18 18 M18 6 L6 18",
  lock: "M8 11 H16 A3 3 0 0 1 19 14 V18 A3 3 0 0 1 16 21 H8 A3 3 0 0 1 5 18 V14 A3 3 0 0 1 8 11 M8 11 V8 A4 4 0 0 1 16 8 V11",
  listen:
    "M4 10 V14 H8 L13 18 V6 L8 10 Z M16.5 9 A4.5 4.5 0 0 1 16.5 15 M19 6.5 A8 8 0 0 1 19 17.5",
  // the band itself, a loop seen from a little above, its sensor in front
  headband:
    "M3 9.5 C3 5 21 5 21 9.5 V14 C21 19.5 3 19.5 3 14 Z M3 9.5 C3 14 21 14 21 9.5 M10.6 15.6 H13.4",
  people:
    "M5.5 8.5 A3.5 3.5 0 1 0 12.5 8.5 A3.5 3.5 0 1 0 5.5 8.5 M2 20 C3 14 15 14 16 20 M15 5.4 A3.5 3.5 0 0 1 16 12 M18.5 14.6 C20.6 15.4 21.7 17.3 22 20",
} as const;

/** `play` is the only filled one, and is drawn apart. */
export type GlassIconName = keyof typeof PATHS | "play";

/** Always decoration: the words beside it, or the control's label, say what it is. */
export function GlassIcon({
  name,
  size = 24,
  stroke = 2.2,
  className,
}: {
  name: GlassIconName;
  size?: number | string;
  stroke?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={className}
      style={{ display: "block", flex: "none", width: size, height: size }}
      fill={name === "play" ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={name === "play" ? "M8 6 L18 12 L8 18 Z" : PATHS[name]} />
    </svg>
  );
}
