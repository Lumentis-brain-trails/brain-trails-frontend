"use client";

/**
 * The exercises of this environment (backend V5-0003): every version the exercises
 * repository's CI published here, and the publish tokens it publishes with.
 *
 * Publishing is the CI's alone (the "fourth door"); this page is the way back and the
 * key to that door. An admin withdraws a version (new sessions stop using it, pinned
 * ones keep it; a fix is a new version) and makes or revokes a token. A token's secret
 * is shown once, in the answer that makes it: it goes into the exercises repository's
 * settings for this environment and nowhere else, so the page keeps it only until it
 * is closed.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useFormatLocale } from "@/i18n/formatLocale";
import { api } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { useFeature } from "@/lib/features";
import { formatDate } from "@/lib/format";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  ListRow,
  SectionTitle,
  Skeleton,
} from "@/components/ui";

/** A version's publication state (`VersionOut`). */
interface Version {
  slug: string;
  version: string;
  state: string;
  checksum: string;
  commit: string;
  paradigm: string;
  published_at: string | null;
  withdrawn_at: string | null;
  created_at: string;
}

/** A publish token without its secret (`TokenRow`). */
interface Token {
  id: string;
  name: string;
  scope: string;
  expires_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
}

/** A new token with its secret, shown this once (`TokenMade`). */
interface TokenMade extends Token {
  token: string;
}

const VERSIONS_KEY = ["admin-exercises", "versions"] as const;
const TOKENS_KEY = ["admin-exercises", "tokens"] as const;
const DEFAULT_DAYS = 90;

/** What a token is now: revoked wins over expired, which wins over usable. */
export function tokenState(
  token: Pick<Token, "revoked_at" | "expires_at">,
  now: Date = new Date()
): "revoked" | "expired" | "active" {
  if (token.revoked_at) return "revoked";
  return new Date(token.expires_at) <= now ? "expired" : "active";
}

export default function AdminExercisesPage() {
  const t = useTranslations("admin.exercises");
  const errorMessage = useErrorMessage();
  const locale = useFormatLocale();
  const enabled = useFeature("exercises");
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [made, setMade] = useState<TokenMade | null>(null);
  const [copied, setCopied] = useState(false);
  // the tokens section's last failure, whichever of its two actions it came from
  const [tokenError, setTokenError] = useState<unknown>(null);

  const versions = useQuery({
    queryKey: VERSIONS_KEY,
    queryFn: () => api.get<Version[]>("admin/exercises"),
    enabled,
  });
  const tokens = useQuery({
    queryKey: TOKENS_KEY,
    queryFn: () => api.get<Token[]>("admin/exercises/tokens"),
    enabled,
  });
  const withdraw = useMutation({
    mutationFn: (v: Version) =>
      api.post<Version>(`admin/exercises/${v.slug}/${v.version}/withdraw`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: VERSIONS_KEY }),
  });
  const make = useMutation({
    mutationFn: () =>
      api.post<TokenMade>("admin/exercises/tokens", {
        name: name.trim(),
        days: DEFAULT_DAYS,
      }),
    onMutate: () => setTokenError(null),
    onError: setTokenError,
    onSuccess: (token) => {
      setMade(token);
      setCopied(false);
      setName("");
      queryClient.invalidateQueries({ queryKey: TOKENS_KEY });
    },
  });
  const revoke = useMutation({
    mutationFn: (id: string) =>
      api.post<Token>(`admin/exercises/tokens/${id}/revoke`, {}),
    onMutate: () => setTokenError(null),
    onError: setTokenError,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TOKENS_KEY }),
  });

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <header className="mb-8">
        <h1 className="type-title">{t("title")}</h1>
        <p className="mt-1 text-ink-2">{t("intro")}</p>
      </header>

      {!enabled && <EmptyState title={t("unavailable")} />}

      {enabled && (
        <>
          <section aria-label={t("versions.title")} className="mb-12">
            <SectionTitle>{t("versions.title")}</SectionTitle>
            {withdraw.isError && (
              <ErrorBanner message={errorMessage(withdraw.error)} />
            )}
            {versions.isLoading && <Skeleton className="h-32" />}
            {versions.isError && (
              <ErrorBanner message={errorMessage(versions.error)} />
            )}
            {versions.data && versions.data.length === 0 && (
              <EmptyState
                title={t("versions.empty")}
                text={t("versions.emptyText")}
              />
            )}
            {versions.data && versions.data.length > 0 && (
              <Card inset>
                {versions.data.map((v) => (
                  <ListRow key={`${v.slug}@${v.version}`}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {v.slug}{" "}
                        <span className="tabular-nums text-ink-2">
                          {v.version}
                        </span>
                      </span>
                      <span className="block text-[13px] text-ink-3">
                        {t("versions.line", {
                          paradigm: v.paradigm,
                          commit: v.commit.slice(0, 7),
                          date: formatDate(
                            v.published_at ?? v.created_at,
                            locale
                          ),
                        })}
                      </span>
                    </span>
                    <span className="text-[13px] text-ink-2">
                      {t(
                        `versions.states.${
                          v.state === "published" ||
                          v.state === "withdrawn" ||
                          v.state === "pending"
                            ? v.state
                            : "other"
                        }`,
                        { state: v.state }
                      )}
                    </span>
                    {v.state === "published" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={withdraw.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              t("versions.confirm", {
                                slug: v.slug,
                                version: v.version,
                              })
                            )
                          )
                            withdraw.mutate(v);
                        }}
                      >
                        {t("versions.withdraw")}
                      </Button>
                    )}
                  </ListRow>
                ))}
              </Card>
            )}
          </section>

          <section aria-label={t("tokens.title")}>
            <SectionTitle>{t("tokens.title")}</SectionTitle>
            <p className="mb-4 text-[14px] text-ink-2">
              {t("tokens.intro", { days: DEFAULT_DAYS })}
            </p>
            {tokenError !== null && (
              <ErrorBanner message={errorMessage(tokenError)} />
            )}

            {made && (
              <Card className="mb-6 border-accent">
                <p className="font-medium">
                  {t("tokens.madeTitle", { name: made.name })}
                </p>
                <p className="mt-1 text-[14px] text-ink-2">
                  {t("tokens.madeText")}
                </p>
                <code
                  data-testid="token-secret"
                  className="mt-3 block select-all break-all rounded-lg bg-surface-2 px-3 py-2 font-mono text-[13px]"
                >
                  {made.token}
                </code>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      void navigator.clipboard
                        ?.writeText(made.token)
                        .then(() => setCopied(true))
                        .catch(() => undefined);
                    }}
                  >
                    {copied ? t("tokens.copied") : t("tokens.copy")}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setMade(null);
                      // the answer that carried the secret goes with the card
                      make.reset();
                    }}
                  >
                    {t("tokens.close")}
                  </Button>
                </div>
              </Card>
            )}

            <form
              className="mb-6 flex flex-wrap items-end gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) make.mutate();
              }}
            >
              <Field label={t("tokens.name")} className="min-w-[260px] flex-1">
                <Input
                  value={name}
                  maxLength={80}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("tokens.namePlaceholder")}
                />
              </Field>
              {/* one secret on screen at a time: a second token would replace it unseen */}
              <Button
                type="submit"
                disabled={!name.trim() || make.isPending || made !== null}
              >
                {t("tokens.make")}
              </Button>
            </form>

            {tokens.isLoading && <Skeleton className="h-24" />}
            {tokens.isError && (
              <ErrorBanner message={errorMessage(tokens.error)} />
            )}
            {tokens.data && tokens.data.length === 0 && (
              <EmptyState title={t("tokens.empty")} />
            )}
            {tokens.data && tokens.data.length > 0 && (
              <Card inset>
                {tokens.data.map((token) => {
                  const state = tokenState(token);
                  return (
                    <ListRow key={token.id}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {token.name}
                        </span>
                        <span className="block text-[13px] text-ink-3">
                          {t("tokens.line", {
                            expires: formatDate(token.expires_at, locale),
                            used: token.last_used_at
                              ? formatDate(token.last_used_at, locale)
                              : t("tokens.never"),
                          })}
                        </span>
                      </span>
                      <span className="text-[13px] text-ink-2">
                        {t(`tokens.states.${state}`)}
                      </span>
                      {state === "active" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={revoke.isPending}
                          onClick={() => {
                            if (
                              window.confirm(
                                t("tokens.confirm", { name: token.name })
                              )
                            )
                              revoke.mutate(token.id);
                          }}
                        >
                          {t("tokens.revoke")}
                        </Button>
                      )}
                    </ListRow>
                  );
                })}
              </Card>
            )}
          </section>
        </>
      )}
    </main>
  );
}
