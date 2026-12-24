/** A page under Me: the way back, a title, its panels. */
import { BackPill, Screen, SkyHeader } from "@/components/glass";
import { WayBack } from "./WayBack";
import { AppScreen } from "@/components/shell/GlassShell";

export function SubPage({
  title,
  below,
  back = "/account",
  returns = false,
  bar = true,
  children,
}: {
  title: string;
  below?: React.ReactNode;
  back?: string;
  /** Several pages lead here: back is where the person came from, `back` without one. */
  returns?: boolean;
  /**
   * The person's places under the page. Off for a page read one screen at a time, which
   * needs the bar's room for its words and has its own way on and its own way back; it
   * then stays one column to read, a phone's width, in a window of any size.
   */
  bar?: boolean;
  children: React.ReactNode;
}) {
  const Frame = bar ? AppScreen : Screen;
  return (
    <Frame horizon={200} className={bar ? undefined : "max-w-[560px]"}>
      {returns ? <WayBack href={back} /> : <BackPill href={back} />}
      <SkyHeader title={title} below={below} />
      {children}
    </Frame>
  );
}
