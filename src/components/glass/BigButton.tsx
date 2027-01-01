/**
 * The buttons: one large one per screen that starts something, one quiet one beside it,
 * small pills for the rest. Never under 56 px.
 */
import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/components/ui";
import { Panel } from "./Panel";
import { GlassIcon, type GlassIconName } from "./icons";

type Action =
  | {
      href: string;
      /** Takes the place of this page: Back leads to the one before it. */
      replace?: boolean;
      onClick?: () => void;
      disabled?: never;
      type?: never;
    }
  | {
      href?: never;
      replace?: never;
      onClick?: () => void;
      disabled?: boolean;
      type?: "button" | "submit";
    };

/** `main` starts, `sun` starts on a dark scene, `quiet` is the other way out. */
export type ButtonKind = "main" | "sun" | "quiet";

export function BigButton({
  kind = "main",
  icon,
  className,
  children,
  ...action
}: {
  kind?: ButtonKind;
  icon?: GlassIconName;
  className?: string;
  children: React.ReactNode;
} & Action) {
  const shared = {
    "data-kind": kind,
    className: cn("g-button pressable", className),
  };
  const inside = (
    <>
      {icon && <GlassIcon name={icon} size="1.05em" stroke={2.5} />}
      <span>{children}</span>
    </>
  );
  if (action.href !== undefined)
    return (
      <Link
        href={action.href}
        replace={action.replace}
        onClick={action.onClick}
        {...shared}
      >
        {inside}
      </Link>
    );
  const { type = "button", onClick, disabled } = action;
  return (
    <button type={type} onClick={onClick} disabled={disabled} {...shared}>
      {inside}
    </button>
  );
}

/**
 * A small pane that is a button: listen, notices, back. `dot` marks something new; say
 * it in the words too ("2 notices"), a dot is not read aloud.
 */
export function Pill({
  icon,
  dot = false,
  label,
  className,
  children,
  ...action
}: {
  icon?: GlassIconName;
  dot?: boolean;
  /** What a screen reader says, where the word alone would not do. */
  label?: string;
  className?: string;
  children: React.ReactNode;
} & Action) {
  const shared = {
    tone: "strong" as const,
    pad: false,
    "aria-label": label,
    className: cn("g-pill pressable", className),
  };
  const inside = (
    <>
      {icon && (
        <span className="relative">
          <GlassIcon name={icon} size={26} />
          {dot && <span className="g-dot -top-1 -right-1" aria-hidden />}
        </span>
      )}
      {children}
    </>
  );
  if (action.href !== undefined)
    return (
      <Panel
        as={Link}
        href={action.href}
        replace={action.replace}
        onClick={action.onClick}
        {...shared}
      >
        {inside}
      </Panel>
    );
  const { type = "button", onClick, disabled } = action;
  return (
    <Panel
      as="button"
      type={type}
      onClick={onClick}
      disabled={disabled}
      {...shared}
    >
      {inside}
    </Panel>
  );
}

/**
 * The way out at the top of a page: one step back, and at the other end straight to
 * Today, so that nobody has to retrace a page after another. `home={false}` where there
 * is no Today to go to (signed out); a function where leaving has something to settle.
 */
export function BackPill({
  home = true,
  ...back
}: ({ href: string } | { onClick: () => void }) & {
  home?: boolean | (() => void);
}) {
  const t = useTranslations("glass");
  return (
    <div className="g-ways">
      <Pill icon="back" {...back}>
        {t("back")}
      </Pill>
      {home !== false && (
        <HomePill onClick={typeof home === "function" ? home : undefined} />
      )}
    </div>
  );
}

/** Straight to Today, at the far end of its row; `onClick` where leaving is not a link. */
export function HomePill({ onClick }: { onClick?: () => void }) {
  const t = useTranslations("glass.nav");
  return (
    <Pill
      icon="today"
      label={t("home")}
      className="ml-auto"
      {...(onClick ? { onClick } : { href: "/today" })}
    >
      {t("today")}
    </Pill>
  );
}

/** Hear the line beside it. The player is the caller's: this is only the button. */
export function ListenPill({
  onClick,
  playing = false,
}: {
  onClick: () => void;
  playing?: boolean;
}) {
  const t = useTranslations("glass");
  return (
    <Pill icon={playing ? "pause" : "listen"} onClick={onClick}>
      {playing ? t("listening") : t("listen")}
    </Pill>
  );
}

/** A way out that is only words, on a panel. */
export function TextLink({
  href,
  replace,
  children,
}: {
  href: string;
  /** Takes the place of this page, which is over: Back leads where it was opened from. */
  replace?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} replace={replace} className="g-link">
      {children}
    </Link>
  );
}
