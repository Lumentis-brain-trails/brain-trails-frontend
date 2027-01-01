/**
 * The bell at the top of Today: what is new is behind it, with a dot when there is
 * something. The dot is amber, and is said in words too (`news`): a dot is not read
 * aloud, and nothing here is told by colour alone.
 *
 * It is told whether there is something by the screen it stands on, and asks for nothing
 * itself: a bell that watched the program on its own asked for it again each time Today
 * was redrawn.
 */
import Link from "next/link";
import { GlassIcon } from "./icons";

export function Bell({
  href,
  label,
  news,
}: {
  href: string;
  /** What is behind it: "Notifications". */
  label: string;
  /** Something new there, in words for a screen reader; absent when there is nothing. */
  news?: string;
}) {
  return (
    <Link href={href} className="g-bell pressable">
      <GlassIcon name="bell" size={26} />
      <span className="sr-only">{label}</span>
      {news && (
        <>
          <span className="g-dot" aria-hidden />
          <span className="sr-only">{`, ${news}`}</span>
        </>
      )}
    </Link>
  );
}
