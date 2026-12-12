"use client";

/**
 * Frank's messages (backend V5-0005): when he writes, where, and which kinds.
 *
 * Every change is saved at once as the whole preference (`PUT /me/notification-prefs`);
 * the backend plans the coming messages again after the save. The time zone follows
 * the browser the first time a person saves, so "10:00" means their morning. Push is
 * a second channel beside email: turning it on asks the browser for permission and
 * subscribes it; on iPhone and iPad the card explains that it needs the home-screen
 * app first. Hidden while the backend reports Frank off in this environment.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  Card,
  ErrorBanner,
  Input,
  ListRow,
  SectionTitle,
} from "@/components/ui";
import { api } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import {
  type FrankPrefs,
  type FrankPrefsOut,
  PREFS_QUERY_KEY,
  PUSH_QUERY_KEY,
  browserTimeZone,
  hasPushSubscription,
  hhmm,
  prefsBody,
  pushSupport,
  subscribePush,
  unsubscribePush,
  usePushConfig,
  useFrankPrefs,
} from "@/lib/frankMessages";

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

function Toggle({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 border-b border-hairline px-5 py-3.5 last:border-b-0">
      <input
        type="checkbox"
        className="mt-1 h-5 w-5 rounded-md accent-(--accent)"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="block">{label}</span>
        {hint && <span className="type-caption text-ink-3">{hint}</span>}
      </span>
    </label>
  );
}

export function FrankMessagesCard() {
  const t = useTranslations("frank");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const prefs = useFrankPrefs();
  const push = usePushConfig();
  const [error, setError] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const support = pushSupport();

  useEffect(() => {
    void hasPushSubscription().then(setSubscribed);
  }, []);

  const save = useMutation({
    mutationFn: (body: FrankPrefs) =>
      api.put<FrankPrefsOut>("me/notification-prefs", prefsBody(body)),
    onSuccess: (data) => {
      setError(null);
      queryClient.setQueryData(PREFS_QUERY_KEY, data);
    },
    onError: (e) => setError(errorMessage(e)),
  });

  const pushToggle = useMutation({
    mutationFn: async (on: boolean) => {
      if (on) {
        const key = push.data?.public_key;
        if (!key) throw new Error("no key");
        return subscribePush(key);
      }
      return unsubscribePush();
    },
    onSuccess: (data, on) => {
      setSubscribed(on);
      if (data) queryClient.setQueryData(PUSH_QUERY_KEY, data);
      const current = prefs.data;
      if (current && current.push !== on)
        save.mutate({
          ...current,
          timezone: browserTimeZone(current.timezone),
          push: on,
        });
    },
    onError: (e) =>
      setError(
        e instanceof DOMException && e.name === "NotAllowedError"
          ? t("push.refused")
          : errorMessage(e)
      ),
  });

  if (!prefs.data?.enabled) return null;
  const data = prefs.data;

  function change(patch: Partial<FrankPrefs>) {
    // The first save carries the browser's zone: the default is the backend's.
    save.mutate({
      ...data,
      timezone: browserTimeZone(data.timezone),
      ...patch,
    });
  }

  function toggleDay(day: number) {
    const days = data.days.includes(day)
      ? data.days.filter((d) => d !== day)
      : [...data.days, day];
    change({ days });
  }

  function toggleKind(kind: string, on: boolean) {
    const off = new Set(data.unsubscribed);
    if (on) off.delete(kind);
    else off.add(kind);
    change({ unsubscribed: [...off] });
  }

  const busy = save.isPending || pushToggle.isPending;
  const pushAvailable = push.data?.enabled === true;

  return (
    <section>
      <SectionTitle>{t("title")}</SectionTitle>
      <Card inset>
        <ListRow className="flex-col items-start gap-2">
          <span>
            <span className="block">{t("days")}</span>
            <span className="type-caption text-ink-3">{t("daysHint")}</span>
          </span>
          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label={t("days")}
          >
            {WEEKDAYS.map((day) => {
              const active = data.days.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={active}
                  disabled={busy}
                  onClick={() => toggleDay(day)}
                  className={
                    "pressable h-8 min-w-10 rounded-full px-3 text-[13px] font-medium " +
                    (active
                      ? "bg-(--accent) text-white"
                      : "bg-surface-2 text-ink-2 hover:text-ink")
                  }
                >
                  {t(`weekday.${day}`)}
                </button>
              );
            })}
          </div>
        </ListRow>
        <ListRow className="justify-between">
          <label htmlFor="frank-at">{t("at")}</label>
          <Input
            id="frank-at"
            type="time"
            className="w-32"
            value={hhmm(data.at)}
            disabled={busy}
            onChange={(e) => e.target.value && change({ at: e.target.value })}
          />
        </ListRow>
        <ListRow className="flex-wrap justify-between">
          <span>
            <span className="block">{t("quiet")}</span>
            <span className="type-caption text-ink-3">
              {t("timezone", { zone: browserTimeZone(data.timezone) })}
            </span>
          </span>
          <span className="flex items-center gap-2">
            <Input
              aria-label={t("quietStart")}
              type="time"
              className="w-32"
              value={hhmm(data.quiet_start)}
              disabled={busy}
              onChange={(e) =>
                e.target.value && change({ quiet_start: e.target.value })
              }
            />
            <span className="text-ink-3">–</span>
            <Input
              aria-label={t("quietEnd")}
              type="time"
              className="w-32"
              value={hhmm(data.quiet_end)}
              disabled={busy}
              onChange={(e) =>
                e.target.value && change({ quiet_end: e.target.value })
              }
            />
          </span>
        </ListRow>
      </Card>

      <h3 className="type-caption mt-5 mb-2 text-ink-3">{t("channels")}</h3>
      <Card inset>
        <Toggle
          label={t("email")}
          checked={data.email}
          disabled={busy}
          onChange={(email) => change({ email })}
        />
        {pushAvailable && support === "supported" && (
          <Toggle
            label={t("push.label")}
            hint={t("push.hint")}
            checked={data.push && subscribed}
            disabled={busy}
            onChange={(on) => pushToggle.mutate(on)}
          />
        )}
        {pushAvailable && support === "add_to_home_screen" && (
          <ListRow>
            <span>
              <span className="block">{t("push.label")}</span>
              <span className="type-caption text-ink-3">{t("push.ios")}</span>
            </span>
          </ListRow>
        )}
      </Card>

      <h3 className="type-caption mt-5 mb-2 text-ink-3">{t("kindsTitle")}</h3>
      <Card inset>
        {data.kinds.map((kind) => (
          <Toggle
            key={kind}
            label={
              t.has(`kind.${kind}` as never) ? t(`kind.${kind}` as never) : kind
            }
            checked={!data.unsubscribed.includes(kind)}
            disabled={busy}
            onChange={(on) => toggleKind(kind, on)}
          />
        ))}
      </Card>

      {error && (
        <div className="mt-3">
          <ErrorBanner message={error} />
        </div>
      )}
    </section>
  );
}
