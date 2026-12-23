"use client";

/**
 * Changing the group's messages (backend V5-0005), for both pages that do: every change
 * is saved at once as the whole preference, and turning push on asks the browser first.
 * Null while the preferences are asked, or where the backend reports them off.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import {
  type FrankPrefs,
  type FrankPrefsOut,
  PREFS_QUERY_KEY,
  PUSH_QUERY_KEY,
  browserTimeZone,
  hasPushSubscription,
  prefsBody,
  pushSupport,
  subscribePush,
  unsubscribePush,
  usePushConfig,
  useFrankPrefs,
} from "@/lib/frankMessages";

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export function useReminders() {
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

  return {
    data,
    busy: save.isPending || pushToggle.isPending,
    error,
    change,
    toggleDay,
    toggleKind,
    /** Push on this device: null where it is off, and what this browser can do. */
    push:
      push.data?.enabled === true
        ? { support, on: data.push && subscribed, set: pushToggle.mutate }
        : null,
  };
}
