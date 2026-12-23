/** A page under Me: the way back, a title, its panels. */
import { BackPill, SkyHeader } from "@/components/glass";
import { AppScreen } from "@/components/shell/GlassShell";

export function SubPage({
  title,
  below,
  back = "/account",
  trail,
  children,
}: {
  title: string;
  below?: React.ReactNode;
  back?: string;
  /** False where words stand on the hills themselves: the dots would cross them. */
  trail?: boolean;
  children: React.ReactNode;
}) {
  return (
    <AppScreen horizon={200} trail={trail}>
      <BackPill href={back} />
      <SkyHeader title={title} below={below} />
      {children}
    </AppScreen>
  );
}
