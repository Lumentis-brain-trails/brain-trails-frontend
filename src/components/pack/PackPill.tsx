/**
 * The backpack at the top of Today, beside the bell: the pack of the level the backend
 * says, with its days beside it. In full colour when something was played today; in
 * outline while today is still open (it tells, it does not ask). With no pack it is not
 * drawn at all: its caller passes one or draws nothing (`packShown`).
 *
 * It opens "Your backpack". To a screen reader it is the days in a sentence and, after
 * days away, what is waiting at home.
 */
import Link from "next/link";
import type { PackShown } from "@/lib/streak";
import { Pack } from "./Pack";
import { usePackWords } from "./words";

export const BACKPACK_HREF = "/progress/backpack";

export function PackPill({ shown }: { shown: PackShown }) {
  const words = usePackWords();
  return (
    <Link
      href={BACKPACK_HREF}
      aria-label={words.pill(shown)}
      className="g-pack-pill pressable"
    >
      <Pack level={shown.pack.level} state={shown.state} height={32} />
      <b className="g-body" aria-hidden>
        {shown.days}
      </b>
    </Link>
  );
}
