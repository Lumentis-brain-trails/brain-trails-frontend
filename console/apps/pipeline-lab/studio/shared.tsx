"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Button, cn } from "@/components/ui";
import { fileSlug } from "./lib/studio";
import {
  downloadSvgAsPng,
  downloadTextArtifact,
  serializeSvgElement,
  type ExportPalette,
} from "./lib/svgExport";

/** Elevated scientific card panel with crisp hairline framing in both dark and light themes. */
export function Panel({
  title,
  subtitle,
  action,
  className,
  children,
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-hairline bg-surface/65 p-5 shadow-[0_8px_32px_rgba(0,0,0,0.18)] backdrop-blur-xl transition-colors",
        className
      )}
    >
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && (
              <h2 className="text-[15px] font-semibold tracking-tight text-ink">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-[12px] text-ink-2">{subtitle}</p>
            )}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * Publication figure frame with Studio Dark / Journal White preview toggle, standalone
 * vector `.svg` download, and 3× print-DPI `.png` raster download.
 */
export function FigureCard({
  title,
  caption,
  children,
}: {
  title: string;
  caption?: string;
  children: (
    ref: React.RefObject<SVGSVGElement | null>,
    palette: ExportPalette
  ) => React.ReactNode;
}) {
  const t = useTranslations("console.pipelineLab.studio.figures");
  const ref = useRef<SVGSVGElement | null>(null);
  const [palette, setPalette] = useState<ExportPalette>("dark");
  const bg = palette === "journal" ? "#ffffff" : "#0b0f19";

  return (
    <Panel
      title={title}
      action={
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setPalette((p) => (p === "dark" ? "journal" : "dark"))
            }
            className="rounded-full border border-hairline bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-2 transition-colors hover:border-hairline-strong hover:text-ink"
          >
            {palette === "journal" ? t("journalTheme") : t("darkTheme")}
          </button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              if (!ref.current) return;
              downloadTextArtifact(
                `${fileSlug(title)}.svg`,
                serializeSvgElement(ref.current, bg, palette),
                "image/svg+xml;charset=utf-8"
              );
            }}
          >
            {t("exportSvg")}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              if (!ref.current) return;
              void downloadSvgAsPng(
                ref.current,
                `${fileSlug(title)}.png`,
                bg,
                3
              );
            }}
          >
            {t("exportPng")}
          </Button>
        </div>
      }
    >
      <div
        data-theme={palette === "journal" ? "light" : "dark"}
        className={cn(
          "overflow-x-auto rounded-xl border border-hairline p-3 transition-colors",
          palette === "journal"
            ? "bg-white text-slate-900"
            : "bg-[#0b0f19] text-slate-100"
        )}
      >
        {children(ref, palette)}
      </div>
      {caption && (
        <p className="mt-3 text-[12px] leading-relaxed text-ink-2">{caption}</p>
      )}
    </Panel>
  );
}

/** Copies `text` to the clipboard and shows feedback for two seconds. */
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

/** Modal dialog over the Studio; closes on Escape or backdrop click. */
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-hairline-strong bg-surface p-6 text-ink shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-hairline pb-3">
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
