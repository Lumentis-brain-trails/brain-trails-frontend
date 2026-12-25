"use client";

/**
 * A password's field with the word that shows what was typed: written blind on a phone
 * or a tablet, a long password is seldom right.
 */
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Input, cn } from "@/components/ui";

export function PasswordInput({
  className,
  ...props
}: Omit<React.ComponentPropsWithRef<"input">, "type">) {
  const t = useTranslations("public.login");
  const [shown, setShown] = useState(false);
  return (
    <span className="relative block">
      <Input
        type={shown ? "text" : "password"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={cn("pr-24", className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        className="absolute inset-y-0 right-0 min-w-20 px-4 text-[15px] font-semibold text-ink"
      >
        {t(shown ? "hide" : "show")}
      </button>
    </span>
  );
}
