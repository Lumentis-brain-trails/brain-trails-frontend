"use client";

/**
 * The second factor of one's own account: set it up, get new spare codes, turn it off.
 *
 * One thing at a time: the password, then the QR code and the first code from the app,
 * then the spare codes, which exist on this screen once and are printed or copied before
 * it is left. Drawn with the primitives of `ui.tsx`, so it sits in the clinic's pages and
 * in the glass ones alike.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { PasswordInput } from "@/components/PasswordInput";
import {
  Button,
  Card,
  ErrorBanner,
  Field,
  Input,
  Skeleton,
} from "@/components/ui";
import { useErrorMessage } from "@/lib/errorMessage";
import { ME_QUERY_KEY, useMe } from "@/lib/me";
import {
  inFours,
  qrImage,
  useMfaCodes,
  useMfaOff,
  useMfaSetup,
} from "@/lib/mfa";
import type { UserInfo } from "@/lib/types";

export function SecondFactor({
  onDone,
}: {
  /** The spare codes were kept: an account that owed the set-up goes on from here. */
  onDone?: () => void;
}) {
  const t = useTranslations("mfa");
  const queryClient = useQueryClient();
  const me = useMe().data;
  const [codes, setCodes] = useState<string[] | null>(null);

  const stands = (mfa: UserInfo["mfa"]) =>
    queryClient.setQueryData<UserInfo>(
      ME_QUERY_KEY,
      (old) => old && { ...old, mfa }
    );

  if (!me) return <Skeleton className="h-40" />;
  if (codes)
    return (
      <SpareCodes
        codes={codes}
        email={me.email}
        onKept={() => {
          setCodes(null);
          stands("on");
          onDone?.();
        }}
      />
    );
  if (me.mfa === "on") return <TurnedOn onCodes={setCodes} onOff={stands} />;
  return (
    <Card className="space-y-5">
      <p>{t(me.mfa === "required" ? "required" : "intro")}</p>
      <SetUp onCodes={setCodes} />
    </Card>
  );
}

/** The password, then the QR code and the first code it gives. */
function SetUp({ onCodes }: { onCodes: (codes: string[]) => void }) {
  const id = useId();
  const t = useTranslations("mfa.setup");
  const errorMessage = useErrorMessage();
  const [password, setPassword] = useState("");
  const setup = useMfaSetup();
  const confirm = useMfaCodes("confirm");

  if (!setup.data)
    return (
      <form
        // a submit before the page's script has loaded must not put what was typed in the address
        method="post"
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setup.mutate(password, { onSuccess: () => setPassword("") });
        }}
      >
        <Field
          htmlFor={`${id}-password`}
          label={t("password")}
          hint={t("passwordHint")}
        >
          <PasswordInput
            id={`${id}-password`}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {setup.isError && <ErrorBanner message={errorMessage(setup.error)} />}
        <Button type="submit" size="lg" disabled={!password || setup.isPending}>
          {t("start")}
        </Button>
      </form>
    );

  return (
    <ol className="list-none space-y-6">
      <li>
        <h2 className="type-subhead">{t("step", { n: 1 })}</h2>
        <p className="mt-1">{t("app")}</p>
      </li>
      <li>
        <h2 className="type-subhead">{t("step", { n: 2 })}</h2>
        <p className="mt-1">{t("scan")}</p>
        {/* the image is drawn by our own server: the secret passes through nobody else */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={qrImage(setup.data.qr_svg)}
          alt={t("qr")}
          className="mt-3 h-52 w-52 rounded-xl bg-white p-2"
        />
        <p className="mt-3">{t("byHand")}</p>
        <p className="mt-1 rounded-xl bg-surface-2 px-4 py-3 font-mono text-[17px] break-words select-all">
          {inFours(setup.data.secret)}
        </p>
      </li>
      <li>
        <h2 className="type-subhead">{t("step", { n: 3 })}</h2>
        <CodeForm
          label={t("first")}
          button={t("confirm")}
          pending={confirm.isPending}
          error={confirm.error}
          onCode={(code) => confirm.mutate(code, { onSuccess: onCodes })}
        />
      </li>
    </ol>
  );
}

function TurnedOn({
  onCodes,
  onOff,
}: {
  onCodes: (codes: string[]) => void;
  onOff: (mfa: UserInfo["mfa"]) => void;
}) {
  const t = useTranslations("mfa.on");
  const [asking, setAsking] = useState<"codes" | "off" | null>(null);
  const recovery = useMfaCodes("recovery");
  const off = useMfaOff();
  return (
    <Card className="space-y-5">
      <div>
        <h2 className="type-subhead">{t("title")}</h2>
        <p className="mt-1">{t("text")}</p>
      </div>
      {asking === null && (
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setAsking("codes")}>
            {t("newCodes")}
          </Button>
          <Button variant="secondary" onClick={() => setAsking("off")}>
            {t("off")}
          </Button>
        </div>
      )}
      {asking === "codes" && (
        <CodeForm
          intro={t("newCodesText")}
          label={t("code")}
          button={t("newCodes")}
          pending={recovery.isPending}
          error={recovery.error}
          onCancel={() => setAsking(null)}
          onCode={(code) => recovery.mutate(code, { onSuccess: onCodes })}
        />
      )}
      {asking === "off" && (
        <CodeForm
          intro={t("offText")}
          label={t("code")}
          button={t("offConfirm")}
          pending={off.isPending}
          error={off.error}
          onCancel={() => setAsking(null)}
          onCode={(code) => off.mutate(code, { onSuccess: onOff })}
        />
      )}
    </Card>
  );
}

/** One field for a code, from the app or one of the spare ones, and what it does. */
function CodeForm({
  intro,
  label,
  button,
  pending,
  error,
  onCode,
  onCancel,
}: {
  intro?: string;
  label: string;
  button: string;
  pending: boolean;
  error: unknown;
  onCode: (code: string) => void;
  onCancel?: () => void;
}) {
  const t = useTranslations("mfa");
  const errorMessage = useErrorMessage();
  const [code, setCode] = useState("");
  return (
    <form
      // a submit before the page's script has loaded must not put what was typed in the address
      method="post"
      className="mt-1 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onCode(code.trim());
        // each code is good once: the next try needs another
        setCode("");
      }}
    >
      {intro && <p>{intro}</p>}
      <Field label={label}>
        <Input
          autoComplete="one-time-code"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={20}
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="max-w-60 font-mono text-[19px] tracking-[0.12em]"
        />
      </Field>
      {error != null && <ErrorBanner message={errorMessage(error)} />}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={code.trim().length < 6 || pending}>
          {button}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            {t("cancel")}
          </Button>
        )}
      </div>
    </form>
  );
}

/** The ten spare codes, this once: on paper or copied, then said to be kept. */
function SpareCodes({
  codes,
  email,
  onKept,
}: {
  codes: string[];
  email: string;
  onKept: () => void;
}) {
  const t = useTranslations("mfa.codes");
  const [copied, setCopied] = useState(false);
  return (
    <Card className="space-y-5" data-print-only>
      <div>
        <h2 className="type-subhead">{t("title")}</h2>
        <p className="mt-1">{t("text")}</p>
        <p className="mt-1 hidden print:block">{email}</p>
      </div>
      <ul className="grid list-none grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-2">
        {codes.map((code) => (
          <li
            key={code}
            className="rounded-lg bg-surface-2 px-3 py-2 text-center font-mono text-[17px]"
          >
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3 print:hidden">
        <Button variant="secondary" onClick={() => window.print()}>
          {t("print")}
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            void navigator.clipboard
              ?.writeText(codes.join("\n"))
              .then(() => setCopied(true))
          }
        >
          {copied ? t("copied") : t("copy")}
        </Button>
        <Button onClick={onKept}>{t("kept")}</Button>
      </div>
    </Card>
  );
}
