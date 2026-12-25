"use client";

/**
 * The Android app's file, for the people we gave the password to (`src/lib/download.ts`):
 * reached from the entry screen and from the sign-in. The app is in no store yet, so the
 * page also says what Android asks when a file is opened, and how to update.
 */
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { AuthPanel } from "@/components/AuthPanel";
import { BigButton } from "@/components/glass";
import { PasswordInput } from "@/components/PasswordInput";
import { SupportContacts } from "@/components/SupportContacts";
import { ErrorBanner, Field } from "@/components/ui";
import {
  type AppFile,
  countDownload,
  download,
  fetchAppFile,
  keyFor,
  normalise,
  versionOf,
} from "@/lib/download";

type Problem = "empty" | "wrong" | "interrupted" | "unreachable";
type Step = "idle" | "checking" | "downloading" | "done";

export default function DownloadPage() {
  const t = useTranslations("public.download");
  const id = useId();
  /** Undefined while it is asked for, null when there is nothing to download. */
  const [file, setFile] = useState<AppFile | null | undefined>(undefined);
  const [password, setPassword] = useState("");
  const [step, setStep] = useState<Step>("idle");
  const [share, setShare] = useState(0);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  // the parts already here, so that trying again goes on from where it stopped
  const parts = useRef<ArrayBuffer[]>([]);

  useEffect(() => {
    fetchAppFile().then(setFile, () => {
      setFile(null);
      setProblem("unreachable");
    });
  }, []);
  useEffect(() => () => void (saved && URL.revokeObjectURL(saved)), [saved]);

  async function start(event: React.FormEvent) {
    event.preventDefault();
    if (!file) return;
    if (!normalise(password)) return setProblem("empty");
    setProblem(null);
    setStep("checking");
    try {
      const key = await keyFor(password, file);
      if (!key) {
        setProblem("wrong");
        return setStep("idle");
      }
      setStep("downloading");
      const blob = await download(key, file, parts.current, setShare);
      const url = URL.createObjectURL(blob);
      setSaved(url);
      setStep("done");
      save(url, file.name);
      countDownload(file);
    } catch {
      setProblem("interrupted");
      setStep("idle");
    }
  }

  const busy = step === "checking" || step === "downloading";
  return (
    <main className="flex flex-1 flex-col items-center gap-5 px-4 py-4 sm:px-6 sm:py-10">
      <AuthPanel className="w-full max-w-[440px] max-sm:p-5">
        <h1 className="g-title m-0">{t("title")}</h1>
        <p className="g-body mt-3 mb-5">
          {file ? t("text", { version: versionOf(file) }) : t("textPlain")}
        </p>
        {problem && <ErrorBanner message={t(`problem.${problem}`)} />}
        {file === null && !problem && (
          <p className="g-body m-0 font-bold">{t("nothing")}</p>
        )}
        {step === "done" && saved && file ? (
          <div className="flex flex-col gap-4" role="status">
            <p className="g-body m-0 font-bold">{t("done")}</p>
            <BigButton kind="quiet" onClick={() => save(saved, file.name)}>
              {t("again")}
            </BigButton>
          </div>
        ) : (
          file !== null && (
            <form
              method="post"
              onSubmit={start}
              className="mt-4 flex flex-col gap-5"
              noValidate
            >
              <Field label={t("password")} htmlFor={`${id}-password`}>
                <PasswordInput
                  id={`${id}-password`}
                  autoComplete="off"
                  autoCapitalize="none"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
              <BigButton type="submit" disabled={busy || !file}>
                {step === "checking"
                  ? t("checking")
                  : step === "downloading"
                    ? t("downloading", { percent: Math.round(share * 100) })
                    : t("submit")}
              </BigButton>
            </form>
          )
        )}
      </AuthPanel>
      <AuthPanel className="w-full max-w-[440px] max-sm:p-5">
        <h2 className="g-heading m-0">{t("install.title")}</h2>
        <ol className="g-body mt-3 mb-0 flex list-decimal flex-col gap-2 pl-6">
          <li>{t("install.open")}</li>
          <li>{t("install.allow")}</li>
          <li>{t("install.unknown")}</li>
        </ol>
        <h2 className="g-heading mt-5 mb-0">{t("update.title")}</h2>
        <p className="g-body mt-3 mb-0">{t("update.text")}</p>
      </AuthPanel>
      <Link
        href="/login"
        className="g-body flex min-h-11 items-center font-semibold text-(--g-ink) underline underline-offset-4"
      >
        {t("back")}
      </Link>
      <SupportContacts className="flex flex-col items-center text-center" />
    </main>
  );
}

/** Hand the file to the browser, which saves it as any other download. */
function save(url: string, name: string): void {
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
}
