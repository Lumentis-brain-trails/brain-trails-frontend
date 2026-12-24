/** A page under Me: the way back, a title, its panels. */
import { BackPill, SkyHeader } from "@/components/glass";
import { AppScreen } from "@/components/shell/GlassShell";

export function SubPage({
  title,
  below,
  back = "/account",
  children,
}: {
  title: string;
  below?: React.ReactNode;
  back?: string;
  children: React.ReactNode;
}) {
  return (
    <AppScreen horizon={200}>
      <BackPill href={back} />
      <SkyHeader title={title} below={below} />
      {children}
    </AppScreen>
  );
}
