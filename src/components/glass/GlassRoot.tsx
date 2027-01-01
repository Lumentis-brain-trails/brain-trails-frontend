/**
 * The scope of the glass look: everything inside takes its tokens, nothing outside
 * changes. It goes on the app's shell, never on <html>.
 *
 * It carries the person's own choices as attributes read by `src/app/glass.css`. An
 * absent `scene` is the moment the person is in: the hour's, or the light they chose
 * (`SceneKeeper` keeps it on <html>); given one, the scope holds it, as the gallery
 * does to show all three. An absent `transparency` or `motion` follows the system.
 */
import "@/app/glass.css";
import { SceneKeeper } from "./SceneKeeper";
import type { Scene, TextSize } from "./tokens";

export { TEXT_SIZES, type TextSize } from "./tokens";

export function GlassRoot({
  text = "normal",
  scene,
  transparency,
  motion,
  className,
  children,
}: {
  text?: TextSize;
  scene?: Scene;
  transparency?: "off";
  motion?: "off";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      data-skin="glass"
      data-text={text}
      data-scene={scene}
      data-transparency={transparency}
      data-motion={motion}
      className={className}
    >
      {!scene && <SceneKeeper />}
      {children}
    </div>
  );
}
