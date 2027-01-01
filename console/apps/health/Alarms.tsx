"use client";

import { useTranslations } from "next-intl";
import { type Alarm, ALARMS, minutesOf } from "./lib/health";

/**
 * What a person should act on, before any number: each alarm that is on, in words, with
 * what to do about it (`docs/RUNBOOK.md`, "Watching the live system"). All off is one
 * quiet line; a snapshot written before the alarms existed says that nobody looked,
 * which is not the same.
 */
export function Alarms({ alarms }: { alarms?: Alarm[] }) {
  const t = useTranslations("console.health.alarms");
  if (!alarms)
    return (
      <p className="px-5 pt-4 text-[13px] text-ink-3" role="status">
        {t("unknown")}
      </p>
    );
  const on = alarms.filter((a) => a.on);
  if (on.length === 0)
    return (
      <p className="px-5 pt-4 text-[13px] text-ink-3" role="status">
        {t("quiet")}
      </p>
    );
  return (
    <ul className="grid gap-2 px-5 pt-4" role="alert">
      {on.map((alarm) => {
        const key = ALARMS.find((k) => k === alarm.key);
        return (
          <li
            key={alarm.key}
            className="rounded-[var(--radius-control)] border border-danger/40 bg-danger/5 px-4 py-3"
          >
            <p className="text-[14px] font-semibold text-danger">
              {key ? t(`${key}.title`) : t("other", { key: alarm.key })}
            </p>
            {key && (
              <>
                <p className="mt-0.5 text-[13px] text-ink">
                  {t(`${key}.what`, {
                    n: alarm.value,
                    minutes: minutesOf(alarm.value),
                    limit: minutesOf(alarm.over),
                  })}
                </p>
                <p className="mt-0.5 text-[13px] text-ink-2">
                  {t(`${key}.do`)}
                </p>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
