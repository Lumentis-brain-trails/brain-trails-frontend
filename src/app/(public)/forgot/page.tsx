"use client";

/**
 * The password forgotten, first half (backend V6-0011): an address, and an email with a
 * link to `/reset`. For whoever has an account, on the site or on the phone.
 *
 * The backend answers the same whether or not the address has an account, and so does
 * this page: it says what to do next, and that nothing arrives where there is none.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { AuthPanel } from "@/components/AuthPanel";
import { AuthResult } from "@/components/AuthResult";
import { BigButton } from "@/components/glass";
import { SupportContacts } from "@/components/SupportContacts";
import { ErrorBanner, Field, Input } from "@/components/ui";
import { ApiRequestError, api } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { type EmailForm, emailSchema } from "@/lib/schemas";
import { useValidationMessage } from "@/lib/validationMessage";

export default function ForgotPage() {
  const t = useTranslations("public.forgot");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const fieldError = useValidationMessage();
  const [error, setError] = useState<unknown>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm<EmailForm>({ resolver: zodResolver(emailSchema) });
  const id = useId();

  async function onSubmit({ email }: EmailForm) {
    setError(null);
    try {
      await api.post("auth/password/forgot", { email, locale });
      setSentTo(email);
    } catch (e) {
      setError(e);
    }
  }

  const limited = error instanceof ApiRequestError && error.status === 429;

  return (
    <main className="flex flex-1 flex-col items-center px-4 py-4 sm:justify-center sm:px-6 sm:py-12">
      {sentTo !== null ? (
        <AuthResult title={t("sent.title")}>
          <p className="g-body m-0 break-words">
            {t("sent.text", { email: sentTo })}
          </p>
          <ol className="g-body m-0 flex list-decimal flex-col gap-2 pl-6">
            <li>{t("sent.open")}</li>
            <li>{t("sent.choose")}</li>
            <li>{t("sent.signIn")}</li>
          </ol>
          <p className="g-body m-0 font-bold">{t("sent.hour")}</p>
          <p className="g-body m-0">{t("sent.nothing")}</p>
          <BigButton kind="quiet" onClick={() => setSentTo(null)}>
            {t("sent.again")}
          </BigButton>
        </AuthResult>
      ) : (
        <AuthPanel className="enter-up w-full max-w-[440px] max-sm:p-5">
          <h1 className="g-title m-0">{t("title")}</h1>
          <p className="g-body mt-3 mb-5">{t("text")}</p>
          <form
            // a submit before the page's script has loaded must not put what was typed in the address
            method="post"
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-col gap-5"
            noValidate
          >
            {error !== null && (
              <ErrorBanner
                message={limited ? t("tooMany") : errorMessage(error)}
              />
            )}
            <Field
              label={t("email")}
              htmlFor={`${id}-email`}
              error={fieldError(form.formState.errors.email?.message)}
            >
              <Input
                id={`${id}-email`}
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                {...form.register("email")}
              />
            </Field>
            <BigButton type="submit" disabled={form.formState.isSubmitting}>
              {t(form.formState.isSubmitting ? "sending" : "submit")}
            </BigButton>
          </form>
        </AuthPanel>
      )}
      <Link
        href="/login"
        className="g-body mt-4 flex min-h-11 items-center font-semibold text-(--g-ink) underline underline-offset-4"
      >
        {t("back")}
      </Link>
      <SupportContacts className="mt-4 flex flex-col items-center text-center" />
    </main>
  );
}
