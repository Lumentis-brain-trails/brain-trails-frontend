/** Something the app has to say itself: it worked, it did not, a thing to know. */
import { Panel } from "./Panel";
import { GlassIcon, type GlassIconName } from "./icons";

/**
 * `problem` is announced at once and says what to do next; the others wait their turn.
 * Never told by colour alone: each has its icon.
 */
export type NoticeKind = "info" | "done" | "problem";

const ICON: Record<NoticeKind, GlassIconName> = {
  info: "bell",
  done: "tick",
  problem: "alert",
};

export function Notice({
  kind = "info",
  title,
  action,
  children,
}: {
  kind?: NoticeKind;
  title?: React.ReactNode;
  /** A pill or a link under the words. */
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <Panel
      tone="strong"
      role={kind === "problem" ? "alert" : "status"}
      className="flex items-start gap-3.5"
    >
      <span
        className="flex h-11 w-11 flex-none items-center justify-center rounded-full"
        style={
          kind === "problem"
            ? { background: "var(--g-warm)", color: "var(--g-solid)" }
            : { background: "var(--g-active)", color: "var(--g-on-active)" }
        }
      >
        <GlassIcon name={ICON[kind]} size={26} stroke={2.8} />
      </span>
      <div className="min-w-0 flex-1 self-center">
        {title && <b className="g-body block">{title}</b>}
        {children && <div className="g-small">{children}</div>}
        {action && <div className="mt-2.5 flex">{action}</div>}
      </div>
    </Panel>
  );
}
