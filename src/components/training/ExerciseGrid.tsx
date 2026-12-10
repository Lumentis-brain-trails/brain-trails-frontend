"use client";

/**
 * The exercises' catalogue as cards (plan V5 C3): each with its name, a line on what
 * it is and one large Play. Played freely, as often as the person likes; nothing here
 * says how they did (no level, no score: ux.md rule 6).
 */
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  Card,
  EmptyState,
  ErrorBanner,
  Skeleton,
  buttonClass,
} from "@/components/ui";
import { useErrorMessage } from "@/lib/errorMessage";
import {
  type ExerciseCard,
  coverUrl,
  exerciseHref,
  localized,
  useExercises,
} from "@/lib/exercises/catalogue";

export function ExerciseGrid({
  base,
}: {
  base: "/exercises" | "/my/exercises";
}) {
  const t = useTranslations("training.catalogue");
  const errorMessage = useErrorMessage();
  const exercises = useExercises();

  if (exercises.isPending)
    return (
      <div className="grid gap-5 sm:grid-cols-2">
        <Skeleton className="h-96" />
        <Skeleton className="h-96" />
      </div>
    );
  if (exercises.isError)
    return <ErrorBanner message={errorMessage(exercises.error)} />;
  if (exercises.data.length === 0)
    return (
      <Card inset>
        <EmptyState title={t("empty")} text={t("emptyText")} />
      </Card>
    );
  return (
    <ul className="grid gap-5 sm:grid-cols-2">
      {exercises.data.map((card) => (
        <li key={card.slug}>
          <ExerciseTile card={card} base={base} />
        </li>
      ))}
    </ul>
  );
}

function ExerciseTile({
  card,
  base,
}: {
  card: ExerciseCard;
  base: "/exercises" | "/my/exercises";
}) {
  const t = useTranslations("training.catalogue");
  const locale = useLocale();
  const title = localized(card.title, locale) || card.slug;
  const summary = localized(card.summary, locale);
  const cover = coverUrl(card);
  return (
    <Card className="flex h-full flex-col gap-5 p-7">
      {cover && (
        // The game's own cover, drawn for a paper ground: it stands on paper in both
        // appearances. Decorative: the title beside it names the exercise.
        // eslint-disable-next-line @next/next/no-img-element -- a file of the exercise's package, on its own origin
        <img
          src={cover}
          alt=""
          width={1200}
          height={800}
          loading="lazy"
          decoding="async"
          className="aspect-[3/2] w-full rounded-2xl bg-[#F4EEE3] object-contain"
        />
      )}
      <div className="flex-1">
        <h3 className="type-heading text-[22px]">{title}</h3>
        {summary && <p className="mt-2 text-[18px] text-ink-2">{summary}</p>}
      </div>
      {card.base_url ? (
        <Link
          href={exerciseHref(base, card.slug, { version: card.version })}
          className={buttonClass("secondary", "lg", "h-14 text-[18px]")}
          aria-label={t("playNamed", { title })}
        >
          {t("play")}
        </Link>
      ) : (
        <p className="text-[16px] text-ink-3">{t("notHere")}</p>
      )}
    </Card>
  );
}
