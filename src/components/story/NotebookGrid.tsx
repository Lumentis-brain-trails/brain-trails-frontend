/**
 * A notebook's twelve pages as a grid: in colour once their session is played, in pencil
 * until then, and today's marked in the "here" tone. A page in colour opens, to be read
 * again. A notebook that is only outlined has no drawings yet: its pages are sheets of
 * paper with their number, ticked once walked.
 */
import { useTranslations } from "next-intl";
import Link from "next/link";
import { GlassIcon } from "@/components/glass";
import type { PageView } from "@/story";
import { PageDrawing } from "./PageDrawing";

export function NotebookGrid({ pages }: { pages: readonly PageView[] }) {
  const t = useTranslations("story.page");
  return (
    <ol className="g-notebook m-0 list-none p-0">
      {pages.map((page) => {
        const place = page.content?.place;
        const coloured = page.state === "coloured";
        const today = page.state === "today";
        const label = place
          ? t(page.state, { page: page.number, place })
          : t(coloured ? "walked" : today ? "next" : "waiting", {
              page: page.number,
            });
        const inside = (
          <>
            {page.content ? (
              <PageDrawing
                drawing={page.content.drawing}
                parts={coloured ? 3 : 0}
              />
            ) : (
              <span
                aria-hidden
                className="g-page g-page-blank"
                data-walked={coloured ? "" : undefined}
              >
                {coloured && <GlassIcon name="tick" size={22} stroke={3} />}
              </span>
            )}
            <span aria-hidden className="g-notebook-number">
              {page.number}
            </span>
          </>
        );
        return (
          <li
            key={page.page}
            className="g-notebook-page"
            aria-current={today ? "step" : undefined}
          >
            {coloured && page.content ? (
              <Link
                href={`/path/page/${page.page}`}
                aria-label={label}
                className="pressable block rounded-[14px]"
              >
                {inside}
              </Link>
            ) : (
              <span role="img" aria-label={label} className="block">
                {inside}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
