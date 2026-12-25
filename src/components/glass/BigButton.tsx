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
  | { href: string; onClick?: () => void; disabled?: never; type?: never }
  | {
      href?: never;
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
      <Link href={action.href} onClick={action.onClick} {...shared}>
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
  className,
  children,
  ...action
}: {
  icon?: GlassIconName;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
} & Action) {
  const shared = {
    tone: "strong" as const,
    pad: false,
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
      <Panel as={Link} href={action.href} onClick={action.onClick} {...shared}>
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

/** Back to where this screen came from; the address is said, never guessed. */
export function BackPill(props: { href: string } | { onClick: () => void }) {
  const t = useTranslations("glass");
  return (
    <div>
      <Pill icon="back" {...props}>
        {t("back")}
      </Pill>
    </div>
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
