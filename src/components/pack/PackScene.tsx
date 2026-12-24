/**
 * The pack on the land, large: the picture at the top of "Your backpack". A far
 * mountain, a meadow and the near ground it stands on, in the moment's colours; the pack
 * always in its own, also after dark (it is a picture, not the room's light). Beside the
 * last pack stands its tent, the door open and a lamp lit. It says nothing to a screen
 * reader: the page says the pack in words under it.
 */
import type { PackLevel } from "@/lib/streak";
import { PackPaths } from "./Pack";
import { type PackArt, SCENE, packArt, sceneLayout } from "./shapes";

/** An art placed in the scene: its box's corner at (x, y), `scale` to a unit. */
function Placed({
  art,
  x,
  y,
  scale,
}: {
  art: PackArt;
  x: number;
  y: number;
  scale: number;
}) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${scale}) translate(${-art.box.x} ${-art.box.y})`}
    >
      {/* the outline is reckoned where the scene is as wide as a phone's column */}
      <PackPaths
        art={art}
        state="full"
        scale={scale * (335 / SCENE.width)}
        ink="var(--p-ink)"
        paper="var(--p-cream)"
      />
    </g>
  );
}

export function PackScene({ level }: { level: PackLevel }) {
  const lay = sceneLayout(level);
  return (
    <svg
      aria-hidden
      data-scene-pack={level}
      className="block w-full"
      viewBox={`0 0 ${SCENE.width} ${SCENE.height}`}
    >
      <rect width={SCENE.width} height={SCENE.height} fill="var(--sky)" />
      <circle {...SCENE.sun} fill="var(--sun)" />
      <path d={SCENE.far} fill="var(--sky-far)" />
      <path d={SCENE.meadow} fill="var(--meadow)" />
      <path d={SCENE.hill} fill="var(--hill)" />
      {lay.tent && <Placed {...lay.tent} />}
      <Placed art={packArt(level)} {...lay.pack} />
    </svg>
  );
}
