"use client";

/**
 * A sheet that rises from the bottom for one question.
 *
 * The browser's own modal dialog: it keeps the focus inside, makes the page behind
 * inert, closes on Escape and gives the focus back, and it is above everything wherever
 * it is written, while still inheriting the tokens of the scope it is written in.
 * Tapping outside closes it too. Mount it to open it.
 */
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef } from "react";
import { Panel } from "./Panel";
import { GlassIcon } from "./icons";

export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const t = useTranslations("glass");
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    // a browser without modal dialogs still shows it, as a plain region
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute("open", "");
    return () => dialog.close?.();
  }, []);

  return (
    <Panel
      as="dialog"
      ref={ref}
      solid
      pad={false}
      aria-labelledby={id}
      className="g-sheet"
      onCancel={(event: React.SyntheticEvent) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event: React.MouseEvent) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {/* the margin is inside, so a tap on it is not a tap outside */}
      <div className="g-sheet-in">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={id} className="g-title m-0">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="pressable flex h-14 w-14 flex-none items-center justify-center rounded-full bg-surface-2"
          >
            <GlassIcon name="close" size={26} stroke={2.8} />
          </button>
        </div>
        {children}
      </div>
    </Panel>
  );
}
