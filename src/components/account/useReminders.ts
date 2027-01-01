"use client";

/**
 * Changing the group's messages (backend V5-0005), for both pages that do: every change
 * is saved at once as the whole preference, and turning push on asks the browser first.
 * The page shows a change before the backend has answered, so several can be made one
 * after the other: the last one stands, and an answer to an older one is not listened to.
 * Null while the preferences are asked, or where the backend reports them off.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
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

  const sent = useRef(0);
  const saving = useMutation({
    mutationFn: ({ body }: { body: FrankPrefs; n: number }) =>
      api.put<FrankPrefsOut>("me/notification-prefs", prefsBody(body)),
    onMutate: ({ body }) => {
      setError(null);
      const before = queryClient.getQueryData<FrankPrefsOut>(PREFS_QUERY_KEY);
      if (before)
        queryClient.setQueryData(PREFS_QUERY_KEY, { ...before, ...body });
    },
    onSuccess: (data, { n }) => {
      if (n === sent.current) queryClient.setQueryData(PREFS_QUERY_KEY, data);
    },
    onError: (e, { n }) => {
      setError(errorMessage(e));
      // what the backend really holds, once the last change has been answered
      if (n === sent.current)
        void queryClient.invalidateQueries({ queryKey: PREFS_QUERY_KEY });
    },
  });
  const save = (body: FrankPrefs) => {
    sent.current += 1;
    saving.mutate({ body, n: sent.current });
  };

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
        save({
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
    save({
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
    /** Only while the browser is being asked about push: a save holds nothing. */
    busy: pushToggle.isPending,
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
