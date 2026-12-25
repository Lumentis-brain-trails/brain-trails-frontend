"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useId, useState } from "react";
import { useForm } from "react-hook-form";
import { signIn } from "@/lib/account";
import { ApiRequestError } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { safePath } from "@/lib/safePath";
import { type AccountForm, accountSchema } from "@/lib/schemas";
import { useValidationMessage } from "@/lib/validationMessage";
import { AuthPanel } from "@/components/AuthPanel";
import { PasswordInput } from "@/components/PasswordInput";
import { SupportContacts } from "@/components/SupportContacts";
import { Button, ErrorBanner, Field, Input } from "@/components/ui";

function LoginForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const t = useTranslations("public.login");
  const tLanding = useTranslations("public.landing");
  const tStatus = useTranslations("auth.status");
  const errorMessage = useErrorMessage();
  const fieldError = useValidationMessage();
  // The thrown error itself, not its sentence: it is put into words at render, so it
  // follows the language if that is switched while the banner is up.
  const [error, setError] = useState<unknown>(null);
  // the password was right and the account asks for its second factor: from the app on
  // the phone, or one of the spare codes for who does not have it at hand
  const [asking, setAsking] = useState<"app" | "spare" | null>(null);
  const [code, setCode] = useState("");
  // on unless they say otherwise: a password asked again every two hours is what makes
  // somebody stop coming (the backend gives whoever sees other people's data one day)
  const [keep, setKeep] = useState(true);
  const form = useForm<AccountForm>({ resolver: zodResolver(accountSchema) });
  // each field is named by reference too (`Field`'s `htmlFor`): the password's label
  // was found by a browser and by nothing else that read the page
  const id = useId();

  /**
   * Why sign-in was refused. The account's status has its own wording here
   * (`auth.status.<code>`), ahead of the general sentence for the same code; anything
   * else reads as any other failed call does.
   */
  function describe(e: unknown): string {
    if (e instanceof ApiRequestError && tStatus.has(e.error.code as never)) {
      return tStatus(e.error.code as never);
    }
    return errorMessage(e);
  }

  async function onSubmit(values: AccountForm) {
    setError(null);
    try {
      await signIn(values.email, values.password, {
        code: asking ? code.trim() : undefined,
        keepSignedIn: keep,
      });
      // a session that expired never signed out: nothing of it may show to this one
      queryClient.clear();
      router.push(safePath(params.get("from")) ?? "/today");
    } catch (e) {
      setCode(""); // each is good once
      if (
        e instanceof ApiRequestError &&
        e.error.code === "mfa_code_required"
      ) {
        setAsking("app");
      } else if (
        e instanceof ApiRequestError &&
        e.error.code === "account_pending"
      ) {
        router.push("/pending");
      } else setError(e);
    }
  }

  return (
    <div className="enter-up flex w-full max-w-[400px] flex-col items-center">
      <h1 className="type-display text-center text-[clamp(2.4rem,7vw,3.5rem)]">
        {asking ? t("code.title") : t("title")}
      </h1>
      <p className="mt-3 text-center text-[17px] text-ink-2">
        {asking ? form.getValues("email") : t("subtitle")}
      </p>
      <AuthPanel className="mt-9 w-full">
        <form
          // a submit before the page's script has loaded must not put what was typed in the address
          method="post"
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-5"
          noValidate
        >
          {error !== null && <ErrorBanner message={describe(error)} />}
          {asking ? (
            <CodeStep
              key={asking}
              which={asking}
              code={code}
              onCode={setCode}
              onOther={() => {
                setCode("");
                setError(null);
                setAsking(asking === "app" ? "spare" : "app");
              }}
              onBack={() => {
                setCode("");
                setError(null);
                setAsking(null);
              }}
            />
          ) : (
            <>
              <Field
                label={t("email")}
                htmlFor={`${id}-email`}
                error={fieldError(form.formState.errors.email?.message)}
              >
                <Input
                  id={`${id}-email`}
                  type="email"
                  autoComplete="email"
                  autoFocus
                  {...form.register("email")}
                />
              </Field>
              <Field
                label={t("password")}
                htmlFor={`${id}-password`}
                error={fieldError(form.formState.errors.password?.message)}
              >
                <PasswordInput
                  id={`${id}-password`}
                  autoComplete="current-password"
                  {...form.register("password")}
                />
              </Field>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={keep}
                  onChange={(e) => setKeep(e.target.checked)}
                  className="mt-0.5 h-6 w-6 flex-none accent-(--accent)"
                />
                <span className="text-[15px]">
                  <span className="block font-semibold">{t("keep")}</span>
                  <span className="block text-ink-2">{t("keepHint")}</span>
                </span>
              </label>
            </>
          )}
          <Button
            type="submit"
            size="lg"
            className="mt-2 w-full"
            disabled={
              form.formState.isSubmitting ||
              (asking !== null && code.trim().length < 6)
            }
          >
            {form.formState.isSubmitting ? t("submitting") : t("submit")}
          </Button>
          {!asking && (
            <Link
              href="/forgot"
              className="flex min-h-11 items-center justify-center text-center text-[16px] font-semibold text-ink underline underline-offset-4"
            >
              {t("forgot")}
            </Link>
          )}
        </form>
      </AuthPanel>
      {!asking && (
        <p className="mt-7 text-center text-[14px] text-ink-2">
          {t.rich("newHere", {
            link: (chunks) => (
              <Link
                className="font-semibold text-ink hover:underline"
                href="/register"
              >
                {chunks}
              </Link>
            ),
          })}
        </p>
      )}
      {!asking && (
        <Link
          href="/download"
          className="mt-3 flex min-h-11 items-center justify-center text-center text-[16px] font-semibold text-ink underline underline-offset-4"
        >
          {tLanding("app")}
        </Link>
      )}
      <SupportContacts className="mt-7 flex flex-col items-center text-center" />
    </div>
  );
}

/** The second factor's field, in place of the address and the password. */
function CodeStep({
  which,
  code,
  onCode,
  onOther,
  onBack,
}: {
  which: "app" | "spare";
  code: string;
  onCode: (code: string) => void;
  onOther: () => void;
  onBack: () => void;
}) {
  const t = useTranslations("public.login.code");
  const app = which === "app";
  const id = useId();
  return (
    <>
      <Field
        label={t(app ? "app" : "spare")}
        hint={t(app ? "appHint" : "spareHint")}
        htmlFor={id}
      >
        <Input
          id={id}
          // a phone shows its digits, and offers the code it was sent
          inputMode={app ? "numeric" : "text"}
          autoComplete={app ? "one-time-code" : "off"}
          autoCapitalize="none"
          spellCheck={false}
          maxLength={20}
          autoFocus
          value={code}
          onChange={(e) => onCode(e.target.value)}
          className="h-14 text-center font-mono text-[22px] tracking-[0.14em]"
        />
      </Field>
      {!app && <p className="text-[14px] text-ink-2">{t("lost")}</p>}
      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="ghost" onClick={onBack}>
          {t("back")}
        </Button>
        <Button variant="ghost" onClick={onOther}>
          {t(app ? "noPhone" : "havePhone")}
        </Button>
      </div>
    </>
  );
}

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-12">
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
