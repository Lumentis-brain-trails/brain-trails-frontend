/**
 * Who tells, as themselves: the cast's own figure, and beside it what is told (the page,
 * the place and its year). Their words come under it, on a panel wide enough to read a
 * memory in.
 */
import { Character } from "@/components/cast/Character";
import { NAME, type Who } from "@/components/cast/shapes";
import { Panel } from "@/components/glass";
import { FocusTitle } from "@/components/moments/Moment";

export function Teller({
  who,
  above,
  title,
}: {
  who: Who;
  above: string;
  title: string;
}) {
  return (
    <header className="g-teller">
      <Character who={who} pose="explain" size={140} label={NAME[who]} />
      {/* on paper: beside the figure the words would cross the sun */}
      <Panel tone="strong" className="mb-2 min-w-0 flex-1 py-3">
        <p className="g-small m-0 font-bold">{above}</p>
        <FocusTitle small>{title}</FocusTitle>
      </Panel>
    </header>
  );
}
