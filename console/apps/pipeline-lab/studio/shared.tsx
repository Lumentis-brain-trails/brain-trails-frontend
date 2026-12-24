"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Button, cn } from "@/components/ui";
import { fileSlug } from "./lib/studio";
import { downloadTextArtifact, serializeSvgElement } from "./lib/svgExport";

/** A dark glass panel, the studio's card. */
export function Panel({
  title,
  action,
  className,
  children,
}: {
  title?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-white/10 bg-white/[0.03] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.25)]",
        className
      )}
    >
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-[15px] font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * A figure with a one-click vector export: the `<svg>` the chart draws is serialised as a
 * standalone `.svg` named after the figure's title.
 */
export function FigureCard({
  title,
  caption,
  children,
}: {
  title: string;
  caption?: string;
  children: (ref: React.RefObject<SVGSVGElement | null>) => React.ReactNode;
}) {
  const t = useTranslations("console.pipelineLab.studio.figures");
  const ref = useRef<SVGSVGElement | null>(null);
  return (
    <Panel
      title={title}
      action={
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            if (!ref.current) return;
            downloadTextArtifact(
              `${fileSlug(title)}.svg`,
              serializeSvgElement(ref.current),
              "image/svg+xml;charset=utf-8"
            );
          }}
        >
          {t("exportSvg")}
        </Button>
      }
    >
      <div className="overflow-x-auto">{children(ref)}</div>
      {caption && <p className="mt-3 text-[12px] text-slate-400">{caption}</p>}
    </Panel>
  );
}

/** Copies `text` to the clipboard and says so for two seconds. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const t = useTranslations("console.pipelineLab.studio");
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? t("copied") : label}
    </Button>
  );
}

/** A modal dialog over the studio; closes on Escape or the backdrop. */
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const t = useTranslations("console.pipelineLab.studio");
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">{title}</h2>
          <Button variant="ghost" size="sm" onClick={onClose}>
            {t("close")}
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}
