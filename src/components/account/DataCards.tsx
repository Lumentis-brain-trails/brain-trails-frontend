"use client";

/**
 * What the account holds about the person, and what they can do with it: the profile,
 * the privacy note, the questions before a recording, a copy, erasure. The same cards on
 * the plain account page and in the glass "My data".
 *
 * Somebody's patient with no seat anywhere (`client`) sees fewer: their clinic keeps
 * their file, what was recorded there belongs to the clinic (the delete dialog says it
 * plainly), and there is no beta to join.
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { type ApplicationData, BetaCard } from "@/components/account/BetaCard";
import { ContextSettingsCard } from "@/components/account/ContextSettingsCard";
import {
  type ConsentData,
  PrivacyCard,
} from "@/components/account/PrivacyCard";
import {
  type ProfileData,
  ProfileCard,
} from "@/components/account/ProfileCard";
import { TransferCard } from "@/components/account/TransferCard";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { PasswordInput } from "@/components/PasswordInput";
import {
  Button,
  Card,
  ErrorBanner,
  Field,
  Icon,
  SectionTitle,
  Skeleton,
} from "@/components/ui";
import { ApiRequestError, api } from "@/lib/api";
import { useContextEnabled } from "@/lib/context";
import { useErrorMessage } from "@/lib/errorMessage";
import { useMe } from "@/lib/me";
import { useSignOut } from "@/lib/signOut";

export function DataCards({ client = false }: { client?: boolean }) {
  const contextEnabled = useContextEnabled();
  const me = useMe();
  // 404 is the normal state of a fresh account now, not an error: registration stopped
  // asking for the profile (V3-0008, amended). `retry: false` keeps it from looking like
  // a flaky request, and `missing` is what the card explains.
  const profile = useQuery({
    queryKey: ["me-profile"],
    queryFn: () => api.get<ProfileData>("auth/me/profile"),
    retry: false,
    enabled: !client,
  });
  const application = useQuery({
    queryKey: ["me-application"],
    queryFn: () => api.get<ApplicationData>("auth/me/application"),
    retry: false,
    enabled: !client,
  });
  const consent = useQuery({
    queryKey: ["me-consent"],
    queryFn: () => api.get<ConsentData>("auth/me/consent"),
    retry: false,
  });
  return (
    <>
      {!client && (
        <section>
          {profile.isLoading ? (
            <Card inset>
              <div className="space-y-2 p-5">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </Card>
          ) : (
            <ProfileCard data={profile.data} missing={!profile.data} />
          )}
        </section>
      )}
      {!client && contextEnabled && <ContextSettingsCard />}
      <section>
        {!consent.isLoading && <PrivacyCard data={consent.data} />}
      </section>
      {!client && (
        <section>
          {!application.isLoading && <BetaCard data={application.data} />}
        </section>
      )}
      {me.data?.role === "admin" && <TransferCard />}
      <CopyAndErase client={client} />
    </>
  );
}

function CopyAndErase({ client }: { client: boolean }) {
  const id = useId();
  const t = useTranslations("account");
  const signOut = useSignOut();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [confirm, setConfirm] = useState(false);
  const [password, setPassword] = useState("");
  const tStatus = useTranslations("auth.status");
  const erase = useMutation({
    mutationFn: () => api.delete("auth/me", { password }),
    onSuccess: async () => {
      toast("success", t("delete.done"));
      await signOut("/");
    },
  });
  // kept: neither the password nor what went wrong waits for the next time it is opened
  const keep = () => {
    setConfirm(false);
    setPassword("");
    erase.reset();
  };
  const wrong =
    erase.error instanceof ApiRequestError &&
    erase.error.error.code === "invalid_credentials";
  return (
    <section>
      <SectionTitle>{t("data.title")}</SectionTitle>
      <Card inset>
        {!client && (
          <a
            href="/api/backend/auth/me/export"
            download="brain-trails-export.json"
            className="pressable flex items-center justify-between gap-3 border-b border-hairline px-5 py-3.5 hover:bg-surface-2"
          >
            <span>
              <span className="block">{t("data.export")}</span>
              <span className="type-caption text-ink-3">
                {t("data.exportHint")}
              </span>
            </span>
            <Icon name="download" className="text-ink-3" />
          </a>
        )}
        <button
          type="button"
          onClick={() => setConfirm(true)}
          className="pressable flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left text-danger hover:bg-surface-2"
        >
          <span>
            <span className="block">{t("data.delete")}</span>
            <span className="type-caption text-ink-3">
              {t(client ? "data.deleteHintClient" : "data.deleteHint")}
            </span>
          </span>
          <Icon name="trash" className="text-ink-3" />
        </button>
      </Card>
      {confirm && (
        <Sheet title={t("delete.title")} onClose={keep}>
          <div className="space-y-4">
            <p className="text-ink-2">
              {t(client ? "delete.textClient" : "delete.text")}
            </p>
            {erase.isError && (
              <ErrorBanner
                message={
                  wrong
                    ? tStatus("invalid_credentials")
                    : errorMessage(erase.error)
                }
              />
            )}
            <Field htmlFor={`${id}-password`} label={t("delete.password")}>
              <PasswordInput
                id={`${id}-password`}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={keep}>
                {t("delete.keep")}
              </Button>
              <Button
                variant="danger"
                disabled={!password || erase.isPending}
                onClick={() => erase.mutate()}
              >
                {erase.isPending ? t("delete.deleting") : t("delete.confirm")}
              </Button>
            </div>
          </div>
        </Sheet>
      )}
    </section>
  );
}
