/**
 * An inner page: the way back, a title, its panels. Back is where the person came from.
 * On a phone's width it has no bar of places, as in the phone app; a wide window keeps
 * its column of them (`AppScreen`'s `inner`).
 */
import { Screen, SkyHeader } from "@/components/glass";
import { WayBack } from "./WayBack";
import { AppScreen } from "@/components/shell/GlassShell";

export function SubPage({
  title,
  below,
  back = "/account",
  bar = true,
  children,
}: {
  title: string;
  below?: React.ReactNode;
  /** Where Back leads whoever arrived straight here, by a link of their own. */
  back?: string;
  /**
   * The person's places beside the page in a wide window. Off for a page read one screen
   * at a time, which has its own way on and its own way back; it then stays one column
   * to read, a phone's width, in a window of any size.
   */
  bar?: boolean;
  children: React.ReactNode;
}) {
  const page = (
    <>
      <WayBack href={back} />
      <SkyHeader title={title} below={below} />
      {children}
    </>
  );
  return bar ? (
    <AppScreen horizon={200} inner>
      {page}
    </AppScreen>
  ) : (
    <Screen horizon={200} className="max-w-[560px]">
      {page}
    </Screen>
  );
}
