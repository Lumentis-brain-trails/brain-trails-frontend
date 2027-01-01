/** The four kinds of place as small pictures: the same shapes the island is made of. */
import type { Biome } from "@/lib/island";

const GROUND: Record<Biome, string> = {
  meadow: "#dff0b4",
  wood: "#bfdfd2",
  mountain: "#e8ddd0",
  lake: "#c9eaf3",
};

const PICTURE: Record<Biome, React.ReactNode> = {
  meadow: (
    <>
      <path
        d="M20 48 V28 M32 48 V36 M44 48 V22"
        stroke="#3f6b2a"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="20" cy="23" r="7" fill="#6c58ae" />
      <circle cx="32" cy="32" r="6.5" fill="#f9cb46" />
      <circle cx="44" cy="18" r="7.5" fill="#f27a6e" />
    </>
  ),
  wood: (
    <>
      <path d="M22 44 V51 M43 44 V51" stroke="#7a4c2a" strokeWidth="5" />
      <path d="M22 13 L36 45 H8 Z" fill="#1c7060" />
      <path d="M43 20 L56 45 H30 Z" fill="#12544a" />
    </>
  ),
  mountain: (
    <>
      <path d="M32 13 L58 50 H6 Z" fill="#8b7a6f" />
      <path
        d="M32 13 L42.5 28 L36 25.5 L31.5 31 L27 25 L21.5 28 Z"
        fill="#fff"
      />
    </>
  ),
  lake: (
    <>
      <path d="M4 38 C14 32 22 42 32 38 S50 34 60 38 V56 H4 Z" fill="#3d9fbd" />
      <path d="M31 12 V34" stroke="#17302c" strokeWidth="3.4" />
      <path
        d="M34 14 L48 32 H34 Z"
        fill="#ffffff"
        stroke="#17302c"
        strokeWidth="2.4"
      />
    </>
  ),
};

/** Decoration: the place's name is beside it. */
export function PlaceIcon({
  biome,
  size = 58,
}: {
  biome: Biome;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden
      className="flex-none rounded-[18px]"
      style={{ background: GROUND[biome] }}
    >
      {PICTURE[biome]}
    </svg>
  );
}
