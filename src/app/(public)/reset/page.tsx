"use client";

/**
 * The password forgotten, second half (backend V6-0011): the page the email opens, on
 * whatever is at hand, usually a phone. One field, written once and readable while it is
 * written; then where to go, for the site and for the app on the phone.
 *
 * The link's token is a credential. It leaves the address bar as soon as it is read
 * (`src/lib/resetToken.ts`), the page sends no `Referer` at all
 * (`src/lib/securityHeaders.ts`) and asks nothing of any other site.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Suspense, useId, useState } from "react";
import { useForm } from "react-hook-form";
import { AuthPanel } from "@/components/AuthPanel";
import { AuthResult } from "@/components/AuthResult";
import { BigButton } from "@/components/glass";
import { PasswordInput } from "@/components/PasswordInput";
import { SupportContacts } from "@/components/SupportContacts";
import { ErrorBanner, Field } from "@/components/ui";
import { ApiRequestError, api } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { forgetResetToken, useResetToken } from "@/lib/resetToken";
import {
  PASSWORD_MIN_LENGTH,
  type PasswordForm,
  passwordSchema,
} from "@/lib/schemas";
import { useValidationMessage } from "@/lib/validationMessage";

function Reset() {
  const t = useTranslations("public.reset");
  const tRegister = useTranslations("public.register");
  const errorMessage = useErrorMessage();
  const fieldError = useValidationMessage();
  const { token, ready } = useResetToken();
  const [outcome, setOutcome] = useState<"done" | "refused" | null>(null);
  const [error, setError] = useState<unknown>(null);
  const form = useForm<PasswordForm>({ resolver: zodResolver(passwordSchema) });
  const id = useId();

  async function onSubmit({ password }: PasswordForm) {
    setError(null);
    try {
      await api.post("auth/password/reset", { token, password });
      forgetResetToken();
      setOutcome("done");
    } catch (e) {
      if (e instanceof ApiRequestError && e.error.code === "invalid_token") {
        forgetResetToken();
        setOutcome("refused");
      } else setError(e);
    }
  }

  if (!ready) return null;
  if (outcome === "done")
    return (
      <AuthResult title={t("done.title")}>
        <p className="g-body m-0">{t("done.phone")}</p>
        <p className="g-body m-0">{t("done.site")}</p>
        <BigButton href="/login">{t("done.signIn")}</BigButton>
      </AuthResult>
    );
  if (outcome === "refused" || !token) {
    const why = outcome === "refused" ? "refused" : "missing";
    return (
      <AuthResult title={t(`${why}.title`)}>
        <p className="g-body m-0">{t(`${why}.text`)}</p>
        <BigButton href="/forgot">{t("askAgain")}</BigButton>
      </AuthResult>
    );
  }
  const wrong = form.formState.errors.password?.message;
  // refused for its length by the backend too: said as the form says it
  const refusedPassword =
    error instanceof ApiRequestError && error.error.code === "validation_error";
  return (
    <AuthPanel className="enter-up w-full max-w-[440px] max-sm:p-5">
      <h1 className="g-title m-0">{t("title")}</h1>
      <form
        // a submit before the page's script has loaded must not put what was typed in the address
        method="post"
        onSubmit={form.handleSubmit(onSubmit)}
        className="mt-5 flex flex-col gap-5"
        noValidate
      >
        {error !== null && !refusedPassword && (
          <ErrorBanner message={errorMessage(error)} />
        )}
        <Field
          label={t("password")}
          hint={tRegister("passwordHint", { min: PASSWORD_MIN_LENGTH })}
          htmlFor={`${id}-password`}
          error={
            // the hint's own sentence again would not read as an answer
            (wrong === "passwordTooShort"
              ? t("tooShort", { min: PASSWORD_MIN_LENGTH })
              : fieldError(wrong)) ??
            (refusedPassword ? t("passwordRefused") : undefined)
          }
        >
          <PasswordInput
            id={`${id}-password`}
            autoComplete="new-password"
            {...form.register("password")}
          />
        </Field>
        <BigButton type="submit" disabled={form.formState.isSubmitting}>
          {t(form.formState.isSubmitting ? "saving" : "submit")}
        </BigButton>
      </form>
    </AuthPanel>
  );
}

export default function ResetPage() {
  return (
    <main className="flex flex-1 flex-col items-center px-4 py-4 sm:justify-center sm:px-6 sm:py-12">
      <Suspense>
        <Reset />
      </Suspense>
      <SupportContacts className="mt-6 flex flex-col items-center text-center" />
    </main>
  );
}
