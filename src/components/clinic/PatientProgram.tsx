"use client";

/**
 * The path of a patient (plan V6, sprint 5; guide 03): where they are, how many of the
 * sessions due each week were done, and what the carer asks for. Enrolling and setting a
 * target are one sheet each, so both together take under a minute.
 */
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import {
  Button,
  Card,
  ErrorBanner,
  Field,
  Input,
  Select,
  Skeleton,
} from "@/components/ui";
import { useFormatLocale } from "@/i18n/formatLocale";
import { useErrorMessage } from "@/lib/errorMessage";
import { localized } from "@/lib/exercises/catalogue";
import { formatDate } from "@/lib/format";
import {
  type PatientProgram as Program,
  type TargetsPatch,
  useEndProgram,
  useEnrol,
  useLevelRanges,
  usePatientProgram,
  useProgramCatalogue,
  useTargets,
} from "@/lib/patientProgram";

/** A game's name; the catalogue's families have the six of the path. */
export function useGameName(): (slug: string) => string {
  const t = useTranslations("therapy.families");
  return (slug) => (t.has(slug as never) ? t(slug as "cucina") : slug);
}

export function PatientProgram({
  subjectId,
  name,
  canEdit,
}: {
  subjectId: string;
  /** How the person is called in a question. */
  name: string;
  /** The reader cares for them, and the file is open. */
  canEdit: boolean;
}) {
  const t = useTranslations("clinic.program");
  const tClinic = useTranslations("clinic");
  const locale = useFormatLocale();
  const language = useLocale();
  const errorMessage = useErrorMessage();
  const gameName = useGameName();
  const program = usePatientProgram(subjectId);
  const [sheet, setSheet] = useState<"enrol" | "targets" | "end" | null>(null);
  const close = () => setSheet(null);

  if (program.isPending) return <Skeleton className="h-32" />;
  if (program.isError)
    return <ErrorBanner message={errorMessage(program.error)} />;
  const p = program.data;
  const title = p ? localized(p.program_title, language) : "";
  const asked = p
    ? [
        p.targets.sessions_per_week != null &&
          t("setWeek", { n: p.targets.sessions_per_week }),
        ...Object.entries(p.targets.levels ?? {}).map(([slug, level]) =>
          t("setLevel", { game: gameName(slug), level })
        ),
      ].filter(Boolean)
    : [];
  return (
    <Card className="c-card p-4!">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-60 flex-1">
          <h3 className="type-heading">{t("title")}</h3>
          <p className="mt-0.5">
            {!p
              ? t("none")
              : p.stage === "upcoming"
                ? t("upcoming", {
                    title,
                    date: formatDate(p.starts_on, locale),
                  })
                : t("week", {
                    title,
                    week: p.week,
                    total: p.weeks_total,
                    stage: tClinic(`stage.${p.stage as "core"}`),
                  })}
          </p>
          {p && (
            <p className="mt-0.5 text-[14px] text-ink-2">
              {p.adherence !== null &&
                `${t("share", {
                  share: p.adherence.toLocaleString(locale, {
                    style: "percent",
                    maximumFractionDigits: 0,
                  }),
                  n: p.sessions_done,
                })} `}
              {asked.length > 0
                ? t("set", { list: asked.join(", ") })
                : t("setNone")}
            </p>
          )}
        </div>
        {canEdit && (
          <div className="c-noprint flex flex-wrap gap-2">
            {p ? (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setSheet("targets")}
                >
                  {t("targets")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSheet("end")}
                >
                  {t("end")}
                </Button>
              </>
            ) : (
              <Button size="sm" onClick={() => setSheet("enrol")}>
                {t("enrol")}
              </Button>
            )}
          </div>
        )}
      </div>
      {p && p.path.length > 0 && <Weeks path={p.path} />}
      {sheet === "enrol" && <Enrol subjectId={subjectId} onClose={close} />}
      {sheet === "targets" && p && (
        <Targets subjectId={subjectId} program={p} onClose={close} />
      )}
      {sheet === "end" && (
        <End subjectId={subjectId} name={name} onClose={close} />
      )}
    </Card>
  );
}

/** The weeks so far: a column of the sessions due, filled as far as they were done. */
function Weeks({ path }: { path: Program["path"] }) {
  const t = useTranslations("clinic.program");
  // a long path keeps its latest half year: the rest is one page of paper too many
  const shown = path.slice(-26);
  return (
    <figure className="mt-3">
      <figcaption className="text-[13px] text-ink-3">
        {t("weeksChart")}
      </figcaption>
      <ol className="mt-2 flex flex-wrap gap-x-1 gap-y-2">
        {shown.map((w) => (
          <li
            key={w.week}
            className="flex w-9 flex-col items-center gap-1"
            aria-label={t("weekSaid", {
              week: w.week,
              done: w.done,
              due: w.due,
            })}
          >
            <span
              aria-hidden
              className="flex h-12 w-full flex-col-reverse gap-px"
            >
              {Array.from({ length: Math.max(w.due, w.done, 1) }, (_, i) => (
                <span
                  key={i}
                  className={`min-h-1 flex-1 rounded-[2px] border ${
                    i < w.done
                      ? i < w.due
                        ? "border-accent bg-accent"
                        : // beyond what was due: there, and told apart
                          "border-accent bg-accent-soft"
                      : w.due === 0
                        ? "border-dashed border-hairline-strong"
                        : "border-ink-3"
                  }`}
                />
              ))}
            </span>
            <span aria-hidden className="text-[11px] text-ink-3 tabular-nums">
              {w.week}
            </span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

const PER_WEEK = [1, 2, 3, 4, 5, 6, 7];

function PerWeek({
  own,
  value,
  onChange,
}: {
  own: number | undefined;
  value: string;
  onChange: (v: string) => void;
}) {
  const t = useTranslations("clinic.program");
  return (
    <Field label={t("perWeek")}>
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t("own", { n: own ?? "–" })}</option>
        {PER_WEEK.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function Buttons({
  onClose,
  busy,
  children,
}: {
  onClose: () => void;
  busy: boolean;
  children: string;
}) {
  const t = useTranslations("clinic.program");
  return (
    <div className="flex justify-end gap-2 pt-2">
      <Button variant="secondary" onClick={onClose}>
        {t("cancel")}
      </Button>
      <Button type="submit" disabled={busy}>
        {children}
      </Button>
    </div>
  );
}

/** Today as `YYYY-MM-DD` in the reader's own time zone. */
function todayHere(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
}

function Enrol({
  subjectId,
  onClose,
}: {
  subjectId: string;
  onClose: () => void;
}) {
  const t = useTranslations("clinic.program");
  const language = useLocale();
  const errorMessage = useErrorMessage();
  const catalogue = useProgramCatalogue();
  const enrol = useEnrol(subjectId);
  const [slug, setSlug] = useState("");
  const [startsOn, setStartsOn] = useState(todayHere);
  const [perWeek, setPerWeek] = useState("");
  const programs = catalogue.data ?? [];
  const chosen = programs.find((p) => p.slug === slug) ?? programs[0];
  return (
    <Sheet title={t("enrol")} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!chosen) return;
          enrol.mutate(
            {
              program: chosen.slug,
              starts_on: startsOn || undefined,
              targets: perWeek
                ? { sessions_per_week: Number(perWeek) }
                : undefined,
            },
            { onSuccess: onClose }
          );
        }}
      >
        {(enrol.isError || catalogue.isError) && (
          <ErrorBanner message={errorMessage(enrol.error ?? catalogue.error)} />
        )}
        <Field
          label={t("which")}
          hint={
            chosen &&
            t("about", {
              sessions: chosen.sessions_per_week,
              weeks: chosen.core_weeks,
              total: chosen.weeks_total,
            })
          }
        >
          <Select
            value={chosen?.slug ?? ""}
            onChange={(e) => setSlug(e.target.value)}
          >
            {programs.map((p) => (
              <option key={p.slug} value={p.slug}>
                {localized(p.title, language)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("startsOn")}>
          <Input
            type="date"
            value={startsOn}
            onChange={(e) => setStartsOn(e.target.value)}
            required
          />
        </Field>
        <PerWeek
          own={chosen?.sessions_per_week}
          value={perWeek}
          onChange={setPerWeek}
        />
        <Buttons onClose={onClose} busy={enrol.isPending || !chosen}>
          {t("start")}
        </Buttons>
      </form>
    </Sheet>
  );
}

function Targets({
  subjectId,
  program: p,
  onClose,
}: {
  subjectId: string;
  program: Program;
  onClose: () => void;
}) {
  const t = useTranslations("clinic.program");
  const errorMessage = useErrorMessage();
  const gameName = useGameName();
  const catalogue = useProgramCatalogue();
  const card = catalogue.data?.find((c) => c.slug === p.program);
  const before = p.targets.levels ?? {};
  // the path's games, and any with a level already asked for
  const games = [
    ...new Set([...(card?.exercises ?? []), ...Object.keys(before)]),
  ];
  const ranges = useLevelRanges(games);
  const save = useTargets(subjectId);
  const [perWeek, setPerWeek] = useState(
    String(p.targets.sessions_per_week ?? "")
  );
  const [levels, setLevels] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(before).map(([k, v]) => [k, String(v)]))
  );
  return (
    <Sheet title={t("targets")} onClose={onClose} className="max-w-lg">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const body: TargetsPatch = {
            sessions_per_week: perWeek ? Number(perWeek) : null,
            levels: Object.fromEntries(
              Object.entries(levels)
                .filter(([, v]) => v !== "")
                .map(([k, v]) => [k, Number(v)])
            ),
          };
          save.mutate(body, { onSuccess: onClose });
        }}
      >
        {save.isError && <ErrorBanner message={errorMessage(save.error)} />}
        <PerWeek
          own={card?.sessions_per_week}
          value={perWeek}
          onChange={setPerWeek}
        />
        <fieldset>
          <legend className="text-[13px] font-medium text-ink-2">
            {t("levels")}
          </legend>
          <p className="mt-1 mb-2 text-[13px] text-ink-3">{t("levelsHint")}</p>
          <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
            {games.map((slug) => {
              const range = ranges[slug];
              const now = p.levels[slug];
              return (
                <label key={slug} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 text-[14px]">
                    {gameName(slug)}
                    <span className="block text-[12px] text-ink-3">
                      {[
                        range && t("levelRange", range),
                        now !== undefined && t("levelNow", { level: now }),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={range?.min ?? 1}
                    max={range?.max}
                    value={levels[slug] ?? ""}
                    onChange={(e) =>
                      setLevels((old) => ({ ...old, [slug]: e.target.value }))
                    }
                    className="w-16! shrink-0 px-2!"
                  />
                </label>
              );
            })}
          </div>
        </fieldset>
        <Buttons onClose={onClose} busy={save.isPending}>
          {t("save")}
        </Buttons>
      </form>
    </Sheet>
  );
}

function End({
  subjectId,
  name,
  onClose,
}: {
  subjectId: string;
  name: string;
  onClose: () => void;
}) {
  const t = useTranslations("clinic.program");
  const errorMessage = useErrorMessage();
  const end = useEndProgram(subjectId);
  return (
    <Sheet title={t("end")} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          end.mutate(undefined, { onSuccess: onClose });
        }}
      >
        {end.isError && <ErrorBanner message={errorMessage(end.error)} />}
        <p>{t("endText", { name })}</p>
        <Buttons onClose={onClose} busy={end.isPending}>
          {t("endConfirm")}
        </Buttons>
      </form>
    </Sheet>
  );
}
