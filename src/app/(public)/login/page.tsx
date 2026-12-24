"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useId, useState } from "react";
import { useForm } from "react-hook-form";
import { ApiRequestError, api } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { type AccountForm, accountSchema } from "@/lib/schemas";
import { useValidationMessage } from "@/lib/validationMessage";
import { AuthPanel } from "@/components/AuthPanel";
import { SupportContacts } from "@/components/SupportContacts";
import { Button, ErrorBanner, Field, Input } from "@/components/ui";

function LoginForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const t = useTranslations("public.login");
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
  const [shown, setShown] = useState(false);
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
      await api.login(
        values.email,
        values.password,
        asking ? code.trim() : undefined
      );
      // a session that expired never signed out: nothing of it may show to this one
      queryClient.clear();
      router.push(params.get("from") ?? "/today");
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
                <span className="relative block">
                  <Input
                    id={`${id}-password`}
                    type={shown ? "text" : "password"}
                    autoComplete="current-password"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="pr-24"
                    {...form.register("password")}
                  />
                  {/* typed blind on a tablet, a long password is seldom right */}
                  <button
                    type="button"
                    onClick={() => setShown((s) => !s)}
                    className="absolute inset-y-0 right-0 min-w-20 px-4 text-[15px] font-semibold text-ink"
                  >
                    {t(shown ? "hide" : "show")}
                  </button>
                </span>
              </Field>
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
