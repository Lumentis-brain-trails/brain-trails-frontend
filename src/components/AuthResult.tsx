"use client";

/**
 * What a form of the way in became once it was sent: a title and what to do next, in the
 * form's own pane. The title takes the focus, so that somebody who listens to the page
 * hears that it changed and a small phone shows it from the top.
 */
import { useEffect, useRef } from "react";
import { AuthPanel } from "@/components/AuthPanel";

export function AuthResult({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <AuthPanel className="enter-up flex w-full max-w-[440px] flex-col gap-4 max-sm:p-5">
      <h1 ref={heading} tabIndex={-1} className="g-title m-0 outline-none">
        {title}
      </h1>
      {children}
    </AuthPanel>
  );
}
