/** The five on one line of ground: how they are met, and how they are compared. */
import { Character } from "./Character";
import type { Who } from "./shapes";

export function Group({
  people,
  size = 300,
}: {
  people: readonly Who[];
  /** The tallest one's height in pixels. */
  size?: number;
}) {
  return (
    <div className="flex items-end justify-center" style={{ height: size }}>
      {people.map((who) => (
        <Character
          key={who}
          who={who}
          pose="intro"
          size={size}
          style={{ marginInline: Math.round(size * -0.113) }}
        />
      ))}
    </div>
  );
}
